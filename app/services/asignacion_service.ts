import { DateTime } from 'luxon'
import db from '@adonisjs/lucid/services/db'
import Proyecto from '#models/proyecto'
import Desarrollador from '#models/desarrollador'
import Asignacion from '#models/asignacion'

export type EstadoPropuesta = 'regular' | 'con_horas_extra' | 'inviable'

export interface ProyectoMotorInput {
  id: number
  nombre: string
  presupuesto: number
  fechaLimite: string | DateTime
  estado: string
}

export interface RequerimientoMotorInput {
  id?: number
  rolRequerido: string
  horasEstimadas: number
}

export interface DesarrolladorMotorInput {
  id: number
  nombre: string
  rolPrincipal: string
  costoHoraNormal: number
  costoHoraExtra: number
  horasContrato: number
}

export interface AsignacionPreviaMotorInput {
  proyectoId: number
  desarrolladorId: number
  horasNormales: number
  horasExtras: number
  proyectoEstado: string
}

export interface EntradaMotorAsignacion {
  proyecto: ProyectoMotorInput
  requerimientos: RequerimientoMotorInput[]
  desarrolladores: DesarrolladorMotorInput[]
  asignacionesExistentes: AsignacionPreviaMotorInput[]
  fechaReferencia?: string | DateTime
}

export interface DetalleAsignacionPropuesta {
  desarrolladorId: number
  desarrollador: string
  rol: string
  horasNormales: number
  horasExtra: number
  costoHoraNormal: number
  costoHoraExtra: number
  costoNormal: number
  costoExtra: number
  costo: number
}

export interface PropuestaAsignacion {
  proyectoId: number
  proyectoNombre: string
  estado: EstadoPropuesta
  asignaciones: DetalleAsignacionPropuesta[]
  costoHorasNormales: number
  costoHorasExtra: number
  costoTotal: number
  presupuesto: number
  margen: number | null
  porcentaje: number | null
  rentable: boolean
  margenNegativo: boolean
  advertencias: string[]
  diasRestantes: number
  diasLaborables: number
  topeExtraPorDesarrollador: number
}

const redondear2 = (valor: number): number => {
  return Math.round((valor + Number.EPSILON) * 100) / 100
}

/**
 * Normaliza el estado de un proyecto para determinar si está activo.
 * Se consideran activos "En Progreso" y "Planificación" sin importar mayúsculas ni tildes.
 */
export function esEstadoProyectoActivo(estado: string): boolean {
  const normalizado = (estado || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
  return normalizado === 'en progreso' || normalizado === 'planificacion'
}

/**
 * Convierte una fecha en texto ISO o DateTime de Luxon al inicio del día.
 */
function aInicioDeDia(fecha: string | DateTime): DateTime {
  if (DateTime.isDateTime(fecha)) {
    return fecha.startOf('day')
  }
  const iso = String(fecha).split('T')[0]
  return DateTime.fromISO(iso).startOf('day')
}

/**
 * Cuenta los días laborables (lunes a viernes) entre fechaInicio (exclusivo) y fechaFin (inclusivo).
 */
export function contarDiasLaborables(fechaInicio: DateTime, fechaFin: DateTime): number {
  if (fechaFin <= fechaInicio) {
    return 0
  }
  let laborables = 0
  let cursor = fechaInicio.plus({ days: 1 })
  while (cursor <= fechaFin) {
    if (cursor.weekday >= 1 && cursor.weekday <= 5) {
      laborables++
    }
    cursor = cursor.plus({ days: 1 })
  }
  return laborables
}

/**
 * Motor puro de asignación de personal para arquitectura de software.
 * No consulta la base de datos directamente para permitir pruebas unitarias aisladas.
 *
 * Reglas de negocio implementadas:
 * 1. Lectura de requerimientos y presupuesto del proyecto seleccionado.
 * 2. Mapeo de disponibilidad:
 *    - Filtra desarrolladores con rolPrincipal igual a rolRequerido.
 *    - Horas ocupadas = suma de horasNormales + horasExtras en OTROS proyectos activos
 *      (En Progreso o Planificación).
 *    - Capacidad hasta la fecha límite = horasContrato * max(0, diasRestantes / 30).
 *    - Horas libres = max(0, capacidad - horasOcupadas).
 *    - Dentro de la misma propuesta se descuenta lo ya asignado para evitar sobreasignación.
 * 3. Asignación regular:
 *    - Cubre horas estimadas con horas normales, ordenando por menor costoHoraNormal.
 * 4. Cuello de botella:
 *    - Si faltan horas, asigna horas extra a los mismos desarrolladores del rol,
 *      ordenando por menor costoHoraExtra, con tope de 2 horas extra por día laborable
 *      hasta la fecha límite por desarrollador.
 *    - Si aun así faltan horas, la propuesta se marca como inviable y no calcula rentabilidad.
 * 5. Proyección financiera:
 *    - costoTotal = suma(horasNormales * costoHoraNormal + horasExtra * costoHoraExtra).
 *    - margen = presupuesto - costoTotal.
 *    - porcentaje = (margen / presupuesto) * 100.
 *    - Si margen < 0 se emite alerta de margen negativo.
 */
export function calcularPropuestaAsignacion(entrada: EntradaMotorAsignacion): PropuestaAsignacion {
  const { proyecto, requerimientos, desarrolladores, asignacionesExistentes } = entrada

  const presupuesto = redondear2(Number(proyecto.presupuesto) || 0)
  const hoy = aInicioDeDia(entrada.fechaReferencia ?? DateTime.now())
  const fechaLimite = aInicioDeDia(proyecto.fechaLimite)

  const diasRestantes = Math.max(0, Math.floor(fechaLimite.diff(hoy, 'days').days))
  const diasLaborables = contarDiasLaborables(hoy, fechaLimite)
  const topeExtraPorDesarrollador = redondear2(diasLaborables * 2)
  const fraccionMes = Math.max(0, diasRestantes / 30)

  const advertencias: string[] = []

  // Si el proyecto no tiene requerimientos, la propuesta es inviable
  if (!requerimientos || requerimientos.length === 0) {
    advertencias.push('El proyecto no tiene requerimientos registrados para generar una propuesta.')
    return {
      proyectoId: proyecto.id,
      proyectoNombre: proyecto.nombre,
      estado: 'inviable',
      asignaciones: [],
      costoHorasNormales: 0,
      costoHorasExtra: 0,
      costoTotal: 0,
      presupuesto,
      margen: null,
      porcentaje: null,
      rentable: false,
      margenNegativo: false,
      advertencias,
      diasRestantes,
      diasLaborables,
      topeExtraPorDesarrollador,
    }
  }

  // Calcular horas ocupadas en OTROS proyectos activos por cada desarrollador
  const horasOcupadasPorDev = new Map<number, number>()
  for (const asig of asignacionesExistentes) {
    if (Number(asig.proyectoId) === Number(proyecto.id)) {
      continue
    }
    if (!esEstadoProyectoActivo(asig.proyectoEstado)) {
      continue
    }
    const devId = Number(asig.desarrolladorId)
    const ocupado = (Number(asig.horasNormales) || 0) + (Number(asig.horasExtras) || 0)
    horasOcupadasPorDev.set(devId, redondear2((horasOcupadasPorDev.get(devId) ?? 0) + ocupado))
  }

  // Inicializar saldos disponibles (normales y tope extra) para descontar entre requerimientos
  const horasLibresRestantes = new Map<number, number>()
  const extraRestante = new Map<number, number>()

  for (const dev of desarrolladores) {
    const capacidad = redondear2(Number(dev.horasContrato) * fraccionMes)
    const ocupadas = horasOcupadasPorDev.get(dev.id) ?? 0
    const libres = Math.max(0, redondear2(capacidad - ocupadas))
    horasLibresRestantes.set(dev.id, libres)
    extraRestante.set(dev.id, topeExtraPorDesarrollador)
  }

  // Acumulador de asignaciones por desarrollador dentro de esta propuesta
  const acumuladoPorDev = new Map<number, DetalleAsignacionPropuesta>()
  const obtenerORegistrarDetalle = (dev: DesarrolladorMotorInput): DetalleAsignacionPropuesta => {
    let detalle = acumuladoPorDev.get(dev.id)
    if (!detalle) {
      detalle = {
        desarrolladorId: dev.id,
        desarrollador: dev.nombre,
        rol: dev.rolPrincipal,
        horasNormales: 0,
        horasExtra: 0,
        costoHoraNormal: redondear2(Number(dev.costoHoraNormal)),
        costoHoraExtra: redondear2(Number(dev.costoHoraExtra)),
        costoNormal: 0,
        costoExtra: 0,
        costo: 0,
      }
      acumuladoPorDev.set(dev.id, detalle)
    }
    return detalle
  }

  let esInviable = false

  // Procesar cada requerimiento secuencialmente descontando disponibilidad compartida
  for (const req of requerimientos) {
    let horasPendientes = redondear2(Number(req.horasEstimadas) || 0)
    if (horasPendientes <= 0) {
      continue
    }

    const candidatos = desarrolladores.filter((d) => d.rolPrincipal === req.rolRequerido)

    if (candidatos.length === 0) {
      esInviable = true
      advertencias.push(
        `No hay desarrolladores registrados con el rol "${req.rolRequerido}" para cubrir ${horasPendientes} horas.`
      )
      continue
    }

    // Paso 3: Asignación regular ordenada por menor costo_hora_normal
    const ordenNormal = [...candidatos].sort((a, b) => {
      const diff = Number(a.costoHoraNormal) - Number(b.costoHoraNormal)
      return diff !== 0 ? diff : a.id - b.id
    })

    for (const dev of ordenNormal) {
      if (horasPendientes <= 0) break
      const libres = horasLibresRestantes.get(dev.id) ?? 0
      if (libres <= 0) continue

      const asignar = redondear2(Math.min(horasPendientes, libres))
      horasLibresRestantes.set(dev.id, redondear2(libres - asignar))
      horasPendientes = redondear2(horasPendientes - asignar)

      const detalle = obtenerORegistrarDetalle(dev)
      detalle.horasNormales = redondear2(detalle.horasNormales + asignar)
    }

    // Paso 4: Cuello de botella -> horas extra ordenadas por menor costo_hora_extra
    if (horasPendientes > 0) {
      const ordenExtra = [...candidatos].sort((a, b) => {
        const diff = Number(a.costoHoraExtra) - Number(b.costoHoraExtra)
        return diff !== 0 ? diff : a.id - b.id
      })

      let extraAsignadasEnReq = 0

      for (const dev of ordenExtra) {
        if (horasPendientes <= 0) break
        const capExtra = extraRestante.get(dev.id) ?? 0
        if (capExtra <= 0) continue

        const asignarExtra = redondear2(Math.min(horasPendientes, capExtra))
        extraRestante.set(dev.id, redondear2(capExtra - asignarExtra))
        horasPendientes = redondear2(horasPendientes - asignarExtra)
        extraAsignadasEnReq = redondear2(extraAsignadasEnReq + asignarExtra)

        const detalle = obtenerORegistrarDetalle(dev)
        detalle.horasExtra = redondear2(detalle.horasExtra + asignarExtra)
      }

      if (horasPendientes > 0) {
        esInviable = true
        advertencias.push(
          `Capacidad insuficiente para el rol "${req.rolRequerido}": faltan ${horasPendientes} horas que no pueden cubrirse ni con horas extra (tope de ${topeExtraPorDesarrollador} h extra por desarrollador).`
        )
      } else if (extraAsignadasEnReq > 0) {
        advertencias.push(
          `Cuello de botella en el rol "${req.rolRequerido}": se proponen ${extraAsignadasEnReq} horas extra para cumplir la fecha límite.`
        )
      }
    }
  }

  // Construir lista final de asignaciones
  const asignaciones: DetalleAsignacionPropuesta[] = []
  let costoHorasNormales = 0
  let costoHorasExtra = 0

  for (const detalle of acumuladoPorDev.values()) {
    if (detalle.horasNormales <= 0 && detalle.horasExtra <= 0) continue
    detalle.costoNormal = redondear2(detalle.horasNormales * detalle.costoHoraNormal)
    detalle.costoExtra = redondear2(detalle.horasExtra * detalle.costoHoraExtra)
    detalle.costo = redondear2(detalle.costoNormal + detalle.costoExtra)
    asignaciones.push(detalle)
    costoHorasNormales = redondear2(costoHorasNormales + detalle.costoNormal)
    costoHorasExtra = redondear2(costoHorasExtra + detalle.costoExtra)
  }

  // Si es inviable, no se calcula rentabilidad
  if (esInviable) {
    return {
      proyectoId: proyecto.id,
      proyectoNombre: proyecto.nombre,
      estado: 'inviable',
      asignaciones,
      costoHorasNormales: 0,
      costoHorasExtra: 0,
      costoTotal: 0,
      presupuesto,
      margen: null,
      porcentaje: null,
      rentable: false,
      margenNegativo: false,
      advertencias,
      diasRestantes,
      diasLaborables,
      topeExtraPorDesarrollador,
    }
  }

  // Paso 5: Proyección financiera
  const costoTotal = redondear2(costoHorasNormales + costoHorasExtra)
  const estado: EstadoPropuesta = costoHorasExtra > 0 ? 'con_horas_extra' : 'regular'
  const margen = redondear2(presupuesto - costoTotal)
  const porcentaje = presupuesto > 0 ? redondear2((margen / presupuesto) * 100) : 0
  const margenNegativo = margen < 0
  const rentable = margen >= 0

  if (margenNegativo) {
    advertencias.push(
      `Alerta de margen negativo: el costo total ($${costoTotal.toFixed(2)}) supera el presupuesto del proyecto ($${presupuesto.toFixed(2)}).`
    )
  }

  return {
    proyectoId: proyecto.id,
    proyectoNombre: proyecto.nombre,
    estado,
    asignaciones,
    costoHorasNormales,
    costoHorasExtra,
    costoTotal,
    presupuesto,
    margen,
    porcentaje,
    rentable,
    margenNegativo,
    advertencias,
    diasRestantes,
    diasLaborables,
    topeExtraPorDesarrollador,
  }
}

/**
 * Capa de servicio que carga datos reales desde PostgreSQL, ejecuta el motor
 * puro y persiste propuestas aprobadas en una transacción.
 */
export default class AsignacionService {
  async generarPropuestaPorProyecto(proyectoId: number) {
    const proyecto = await Proyecto.query()
      .where('id', proyectoId)
      .preload('requerimientos', (q) => q.orderBy('id', 'asc'))
      .firstOrFail()

    const desarrolladores = await Desarrollador.query().orderBy('id', 'asc')
    const asignacionesExistentes = await Asignacion.query().preload('proyecto')

    const propuesta = calcularPropuestaAsignacion({
      proyecto: {
        id: proyecto.id,
        nombre: proyecto.nombre,
        presupuesto: Number(proyecto.presupuesto),
        fechaLimite: proyecto.fechaLimite,
        estado: proyecto.estado,
      },
      requerimientos: proyecto.requerimientos.map((r) => ({
        id: r.id,
        rolRequerido: r.rolRequerido,
        horasEstimadas: Number(r.horasEstimadas),
      })),
      desarrolladores: desarrolladores.map((d) => ({
        id: d.id,
        nombre: d.nombre,
        rolPrincipal: d.rolPrincipal,
        costoHoraNormal: Number(d.costoHoraNormal),
        costoHoraExtra: Number(d.costoHoraExtra),
        horasContrato: Number(d.horasContrato),
      })),
      asignacionesExistentes: asignacionesExistentes.map((a) => ({
        proyectoId: Number(a.proyectoId),
        desarrolladorId: Number(a.desarrolladorId),
        horasNormales: Number(a.horasNormales),
        horasExtras: Number(a.horasExtras),
        proyectoEstado: a.proyecto ? a.proyecto.estado : '',
      })),
    })

    return {
      proyecto: {
        id: proyecto.id,
        nombre: proyecto.nombre,
        presupuesto: Number(proyecto.presupuesto),
        fechaLimite: proyecto.fechaLimite ? proyecto.fechaLimite.toFormat('yyyy-MM-dd') : '',
        estado: proyecto.estado,
        requerimientos: proyecto.requerimientos.map((r) => ({
          id: r.id,
          rolRequerido: r.rolRequerido,
          horasEstimadas: Number(r.horasEstimadas),
        })),
      },
      propuesta,
    }
  }

  /**
   * Recalcula la propuesta directamente en el servidor y, si es viable,
   * reemplaza las asignaciones previas del proyecto dentro de una transacción.
   */
  async aprobarPropuesta(proyectoId: number) {
    const { proyecto, propuesta } = await this.generarPropuestaPorProyecto(proyectoId)

    if (propuesta.estado === 'inviable') {
      return {
        ok: false as const,
        mensaje: 'No se puede aprobar una propuesta inviable.',
        proyecto,
        propuesta,
      }
    }

    await db.transaction(async (trx) => {
      await Asignacion.query({ client: trx }).where('proyectoId', proyectoId).delete()

      for (const item of propuesta.asignaciones) {
        await Asignacion.create(
          {
            proyectoId,
            desarrolladorId: item.desarrolladorId,
            horasNormales: item.horasNormales,
            horasExtras: item.horasExtra,
            costoTotal: item.costo,
          },
          { client: trx }
        )
      }
    })

    return {
      ok: true as const,
      mensaje: `Propuesta aprobada y guardada exitosamente para el proyecto "${proyecto.nombre}".`,
      proyecto,
      propuesta,
    }
  }
}
