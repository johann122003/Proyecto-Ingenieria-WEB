import { test } from '@japa/runner'
import { calcularPropuestaAsignacion } from '#services/asignacion_service'

test.group('Core: Motor de Asignación (función pura)', () => {
  test('propuesta regular: cubre horas con tarifa normal ordenada por menor costo', ({ assert }) => {
    const resultado = calcularPropuestaAsignacion({
      fechaReferencia: '2026-06-01',
      proyecto: {
        id: 1,
        nombre: 'Proyecto Regular',
        presupuesto: 15000,
        fechaLimite: '2026-07-01', // 30 días -> 1.0 mes
        estado: 'Planificación',
      },
      requerimientos: [
        { rolRequerido: 'Desarrollador React', horasEstimadas: 40 },
        { rolRequerido: 'Backend Node.js', horasEstimadas: 20 },
      ],
      desarrolladores: [
        {
          id: 1,
          nombre: 'Ana Gómez',
          rolPrincipal: 'Desarrollador React',
          costoHoraNormal: 45,
          costoHoraExtra: 65,
          horasContrato: 160,
        },
        {
          id: 2,
          nombre: 'Mateo Fernández',
          rolPrincipal: 'Desarrollador React',
          costoHoraNormal: 40,
          costoHoraExtra: 60,
          horasContrato: 160,
        },
        {
          id: 3,
          nombre: 'Carlos Rodríguez',
          rolPrincipal: 'Backend Node.js',
          costoHoraNormal: 50,
          costoHoraExtra: 75,
          horasContrato: 160,
        },
      ],
      asignacionesExistentes: [],
    })

    assert.equal(resultado.estado, 'regular')
    assert.equal(resultado.asignaciones.length, 2)
    // Mateo es más económico ($40 vs $45) y cubre las 40h completas
    const mateo = resultado.asignaciones.find((a) => a.desarrollador === 'Mateo Fernández')
    assert.isDefined(mateo)
    assert.equal(mateo!.horasNormales, 40)
    assert.equal(mateo!.horasExtra, 0)
    assert.equal(mateo!.costo, 1600)

    const carlos = resultado.asignaciones.find((a) => a.desarrollador === 'Carlos Rodríguez')
    assert.isDefined(carlos)
    assert.equal(carlos!.horasNormales, 20)
    assert.equal(carlos!.horasExtra, 0)
    assert.equal(carlos!.costo, 1000)

    assert.equal(resultado.costoHorasNormales, 2600)
    assert.equal(resultado.costoHorasExtra, 0)
    assert.equal(resultado.costoTotal, 2600)
    assert.equal(resultado.margen, 12400)
    assert.equal(resultado.porcentaje, 82.67)
    assert.isTrue(resultado.rentable)
    assert.isFalse(resultado.margenNegativo)
  })

  test('propuesta con horas extra: descuenta otros proyectos activos y asigna extra al más barato', ({
    assert,
  }) => {
    const resultado = calcularPropuestaAsignacion({
      fechaReferencia: '2026-06-01', // lunes
      proyecto: {
        id: 2,
        nombre: 'Proyecto Cuello de Botella',
        presupuesto: 10000,
        fechaLimite: '2026-07-01', // 30 días -> capacidad 160h, 22 días laborables -> tope 44h extra
        estado: 'Planificación',
      },
      requerimientos: [{ rolRequerido: 'Fullstack', horasEstimadas: 35 }],
      desarrolladores: [
        {
          id: 10,
          nombre: 'Dev A',
          rolPrincipal: 'Fullstack',
          costoHoraNormal: 50,
          costoHoraExtra: 95,
          horasContrato: 160,
        },
        {
          id: 11,
          nombre: 'Dev B',
          rolPrincipal: 'Fullstack',
          costoHoraNormal: 60,
          costoHoraExtra: 80, // extra más barato
          horasContrato: 160,
        },
      ],
      asignacionesExistentes: [
        // Otro proyecto activo ocupa 150h de Dev A (le quedan 10h) y 150h de Dev B (le quedan 10h)
        {
          proyectoId: 99,
          desarrolladorId: 10,
          horasNormales: 150,
          horasExtras: 0,
          proyectoEstado: 'En Progreso',
        },
        {
          proyectoId: 99,
          desarrolladorId: 11,
          horasNormales: 150,
          horasExtras: 0,
          proyectoEstado: 'En Progreso',
        },
        // Proyecto finalizado NO debe descontar disponibilidad
        {
          proyectoId: 100,
          desarrolladorId: 10,
          horasNormales: 80,
          horasExtras: 0,
          proyectoEstado: 'Finalizado',
        },
      ],
    })

    assert.equal(resultado.estado, 'con_horas_extra')
    assert.isAbove(resultado.advertencias.length, 0)

    const devA = resultado.asignaciones.find((a) => a.desarrolladorId === 10)!
    const devB = resultado.asignaciones.find((a) => a.desarrolladorId === 11)!

    // Normales: 10h de Dev A ($50) + 10h de Dev B ($60) = 20h normales ($1,100)
    // Extra faltantes: 15h -> todas a Dev B porque su tarifa extra ($80) es menor que Dev A ($95)
    assert.equal(devA.horasNormales, 10)
    assert.equal(devA.horasExtra, 0)
    assert.equal(devB.horasNormales, 10)
    assert.equal(devB.horasExtra, 15)

    assert.equal(resultado.costoHorasNormales, 1100)
    assert.equal(resultado.costoHorasExtra, 1200)
    assert.equal(resultado.costoTotal, 2300)
    assert.equal(resultado.margen, 7700)
    assert.equal(resultado.porcentaje, 77)
    assert.isTrue(resultado.rentable)
  })

  test('propuesta inviable: no alcanza capacidad ni con tope de horas extra y no calcula rentabilidad', ({
    assert,
  }) => {
    const resultado = calcularPropuestaAsignacion({
      fechaReferencia: '2026-06-01', // lunes
      proyecto: {
        id: 3,
        nombre: 'Proyecto Imposible',
        presupuesto: 50000,
        fechaLimite: '2026-06-06', // 5 días calendario -> 4 días laborables -> tope 8h extra
        estado: 'Planificación',
      },
      requerimientos: [{ rolRequerido: 'Fullstack', horasEstimadas: 100 }],
      desarrolladores: [
        {
          id: 1,
          nombre: 'Dev Único',
          rolPrincipal: 'Fullstack',
          costoHoraNormal: 50,
          costoHoraExtra: 75,
          horasContrato: 120, // capacidad en 5 días = 120 * 5/30 = 20h + 8h extra = 28h máx < 100h
        },
      ],
      asignacionesExistentes: [],
    })

    assert.equal(resultado.estado, 'inviable')
    assert.isNull(resultado.margen)
    assert.isNull(resultado.porcentaje)
    assert.isFalse(resultado.rentable)
    assert.isAbove(resultado.advertencias.length, 0)
  })

  test('margen negativo: calcula el déficit y activa la alerta de margen negativo', ({ assert }) => {
    const resultado = calcularPropuestaAsignacion({
      fechaReferencia: '2026-06-01',
      proyecto: {
        id: 4,
        nombre: 'Proyecto Deficitario',
        presupuesto: 1000,
        fechaLimite: '2026-07-01',
        estado: 'Planificación',
      },
      requerimientos: [{ rolRequerido: 'Backend Node.js', horasEstimadas: 40 }],
      desarrolladores: [
        {
          id: 5,
          nombre: 'Senior Backend',
          rolPrincipal: 'Backend Node.js',
          costoHoraNormal: 50,
          costoHoraExtra: 80,
          horasContrato: 160,
        },
      ],
      asignacionesExistentes: [],
    })

    assert.equal(resultado.estado, 'regular')
    assert.equal(resultado.costoTotal, 2000)
    assert.equal(resultado.presupuesto, 1000)
    assert.equal(resultado.margen, -1000)
    assert.equal(resultado.porcentaje, -100)
    assert.isFalse(resultado.rentable)
    assert.isTrue(resultado.margenNegativo)
    assert.isTrue(
      resultado.advertencias.some((a) => a.toLowerCase().includes('margen negativo'))
    )
  })

  test('evita sobreasignación entre múltiples requerimientos del mismo proyecto', ({ assert }) => {
    const resultado = calcularPropuestaAsignacion({
      fechaReferencia: '2026-06-01',
      proyecto: {
        id: 5,
        nombre: 'Proyecto Multi Requerimiento',
        presupuesto: 25000,
        fechaLimite: '2026-06-16', // 15 días -> capacidad 80h para contrato de 160h
        estado: 'Planificación',
      },
      requerimientos: [
        { rolRequerido: 'Desarrollador React', horasEstimadas: 60 },
        { rolRequerido: 'Desarrollador React', horasEstimadas: 40 },
      ],
      desarrolladores: [
        {
          id: 1,
          nombre: 'Dev Barato',
          rolPrincipal: 'Desarrollador React',
          costoHoraNormal: 40,
          costoHoraExtra: 70,
          horasContrato: 160, // 80h libres en 15 días
        },
        {
          id: 2,
          nombre: 'Dev Segundo',
          rolPrincipal: 'Desarrollador React',
          costoHoraNormal: 50,
          costoHoraExtra: 80,
          horasContrato: 160, // 80h libres en 15 días
        },
      ],
      asignacionesExistentes: [],
    })

    assert.equal(resultado.estado, 'regular')
    const barato = resultado.asignaciones.find((a) => a.desarrolladorId === 1)!
    const segundo = resultado.asignaciones.find((a) => a.desarrolladorId === 2)!

    // Req 1 toma 60h de Dev Barato (le quedan 20h libres).
    // Req 2 solo puede tomar las 20h restantes de Dev Barato (total 80h, nunca > 80h) y 20h de Dev Segundo.
    assert.equal(barato.horasNormales, 80)
    assert.equal(barato.horasExtra, 0)
    assert.equal(segundo.horasNormales, 20)
    assert.equal(segundo.horasExtra, 0)
    assert.equal(resultado.costoTotal, 80 * 40 + 20 * 50)
  })

  test('caso de referencia del wireframe: Lucas 30N+10E, Sofía 10N, Martín 20N -> 4750 total, margen 15250 (76.25%)', ({
    assert,
  }) => {
    const resultado = calcularPropuestaAsignacion({
      fechaReferencia: '2026-06-01', // lunes
      proyecto: {
        id: 10,
        nombre: 'Plataforma E-commerce Wireframe',
        presupuesto: 20000,
        fechaLimite: '2026-06-16', // 15 días calendario -> fracción 0.5 -> 80h de capacidad; 11 días laborables -> 22h tope extra
        estado: 'En Progreso',
      },
      requerimientos: [
        { rolRequerido: 'Desarrollador React', horasEstimadas: 50 },
        { rolRequerido: 'Backend Node.js', horasEstimadas: 20 },
      ],
      desarrolladores: [
        {
          id: 1,
          nombre: 'Lucas Morales',
          rolPrincipal: 'Desarrollador React',
          costoHoraNormal: 60,
          costoHoraExtra: 90,
          horasContrato: 160,
        },
        {
          id: 2,
          nombre: 'Sofía Herrera',
          rolPrincipal: 'Desarrollador React',
          costoHoraNormal: 65,
          costoHoraExtra: 95,
          horasContrato: 160,
        },
        {
          id: 3,
          nombre: 'Martín Gómez',
          rolPrincipal: 'Backend Node.js',
          costoHoraNormal: 70,
          costoHoraExtra: 100,
          horasContrato: 160,
        },
      ],
      asignacionesExistentes: [
        // Lucas tiene 50h ocupadas -> le quedan 30h libres
        {
          proyectoId: 99,
          desarrolladorId: 1,
          horasNormales: 50,
          horasExtras: 0,
          proyectoEstado: 'En Progreso',
        },
        // Sofía tiene 70h ocupadas -> le quedan 10h libres
        {
          proyectoId: 99,
          desarrolladorId: 2,
          horasNormales: 70,
          horasExtras: 0,
          proyectoEstado: 'En Progreso',
        },
      ],
    })

    assert.equal(resultado.estado, 'con_horas_extra')

    const lucas = resultado.asignaciones.find((a) => a.desarrollador === 'Lucas Morales')!
    const sofia = resultado.asignaciones.find((a) => a.desarrollador === 'Sofía Herrera')!
    const martin = resultado.asignaciones.find((a) => a.desarrollador === 'Martín Gómez')!

    assert.equal(lucas.horasNormales, 30)
    assert.equal(lucas.horasExtra, 10)
    assert.equal(lucas.costoNormal, 1800)
    assert.equal(lucas.costoExtra, 900)
    assert.equal(lucas.costo, 2700)

    assert.equal(sofia.horasNormales, 10)
    assert.equal(sofia.horasExtra, 0)
    assert.equal(sofia.costo, 650)

    assert.equal(martin.horasNormales, 20)
    assert.equal(martin.horasExtra, 0)
    assert.equal(martin.costo, 1400)

    assert.equal(resultado.costoHorasNormales, 3850)
    assert.equal(resultado.costoHorasExtra, 900)
    assert.equal(resultado.costoTotal, 4750)
    assert.equal(resultado.presupuesto, 20000)
    assert.equal(resultado.margen, 15250)
    assert.equal(resultado.porcentaje, 76.25)
    assert.isTrue(resultado.rentable)
    assert.isFalse(resultado.margenNegativo)
  })
})
