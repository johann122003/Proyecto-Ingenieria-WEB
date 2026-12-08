import type { HttpContext } from '@adonisjs/core/http'
import Desarrollador from '#models/desarrollador'
import Proyecto from '#models/proyecto'
import { esEstadoProyectoActivo } from '#services/asignacion_service'

const redondear2 = (valor: number): number => {
  return Math.round((valor + Number.EPSILON) * 100) / 100
}

export default class ConsultaController {
  async index({ inertia }: HttpContext) {
    const desarrolladores = await Desarrollador.query()
      .preload('asignaciones', (q) => q.preload('proyecto').orderBy('id', 'asc'))
      .orderBy('nombre', 'asc')

    const todosProyectos = await Proyecto.query()
      .preload('asignaciones', (q) => q.preload('desarrollador'))
      .orderBy('id', 'desc')

    // Carga por desarrollador (en qué proyectos trabaja y sus horas)
    const cargaDesarrolladores = desarrolladores.map((dev) => {
      const proyectosAsignados = dev.asignaciones.map((a) => {
        const horasNormales = redondear2(Number(a.horasNormales) || 0)
        const horasExtras = redondear2(Number(a.horasExtras) || 0)
        return {
          asignacionId: a.id,
          proyectoId: a.proyectoId,
          proyectoNombre: a.proyecto ? a.proyecto.nombre : `Proyecto #${a.proyectoId}`,
          proyectoEstado: a.proyecto ? a.proyecto.estado : 'Sin estado',
          horasNormales,
          horasExtras,
          horasTotales: redondear2(horasNormales + horasExtras),
          costoTotal: redondear2(Number(a.costoTotal) || 0),
        }
      })

      const totalHorasNormales = redondear2(
        proyectosAsignados.reduce((acc, p) => acc + p.horasNormales, 0)
      )
      const totalHorasExtras = redondear2(
        proyectosAsignados.reduce((acc, p) => acc + p.horasExtras, 0)
      )
      const totalCosto = redondear2(proyectosAsignados.reduce((acc, p) => acc + p.costoTotal, 0))

      return {
        id: dev.id,
        nombre: dev.nombre,
        rolPrincipal: dev.rolPrincipal,
        horasContrato: Number(dev.horasContrato),
        proyectos: proyectosAsignados,
        totalHorasNormales,
        totalHorasExtras,
        totalHoras: redondear2(totalHorasNormales + totalHorasExtras),
        totalCosto,
      }
    })

    // Proyectos en curso (activos: En Progreso o Planificación) con su costo asignado y margen
    const proyectosEnCurso = todosProyectos
      .filter((p) => esEstadoProyectoActivo(p.estado))
      .map((p) => {
        const presupuesto = redondear2(Number(p.presupuesto) || 0)
        const costoAsignado = redondear2(
          p.asignaciones.reduce((acc, a) => acc + (Number(a.costoTotal) || 0), 0)
        )
        const horasNormales = redondear2(
          p.asignaciones.reduce((acc, a) => acc + (Number(a.horasNormales) || 0), 0)
        )
        const horasExtras = redondear2(
          p.asignaciones.reduce((acc, a) => acc + (Number(a.horasExtras) || 0), 0)
        )
        const margen = redondear2(presupuesto - costoAsignado)
        const porcentajeMargen =
          presupuesto > 0 ? redondear2((margen / presupuesto) * 100) : 0

        return {
          id: p.id,
          nombre: p.nombre,
          estado: p.estado,
          fechaLimite: p.fechaLimite ? p.fechaLimite.toFormat('yyyy-MM-dd') : '',
          presupuesto,
          costoAsignado,
          horasNormales,
          horasExtras,
          cantidadDesarrolladores: p.asignaciones.length,
          margen,
          porcentajeMargen,
          rentable: margen >= 0,
        }
      })

    // Rentabilidad general de proyectos en curso
    const presupuestoTotal = redondear2(
      proyectosEnCurso.reduce((acc, p) => acc + p.presupuesto, 0)
    )
    const costoTotalAsignado = redondear2(
      proyectosEnCurso.reduce((acc, p) => acc + p.costoAsignado, 0)
    )
    const margenGeneral = redondear2(presupuestoTotal - costoTotalAsignado)
    const porcentajeGeneral =
      presupuestoTotal > 0 ? redondear2((margenGeneral / presupuestoTotal) * 100) : 0

    const rentabilidadGeneral = {
      totalProyectosEnCurso: proyectosEnCurso.length,
      proyectosConAsignacion: proyectosEnCurso.filter((p) => p.cantidadDesarrolladores > 0).length,
      presupuestoTotal,
      costoTotalAsignado,
      margenGeneral,
      porcentajeGeneral,
      rentable: margenGeneral >= 0,
    }

    return inertia.render('consulta/index', {
      cargaDesarrolladores,
      proyectosEnCurso,
      rentabilidadGeneral,
    })
  }
}
