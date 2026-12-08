import type { HttpContext } from '@adonisjs/core/http'
import Proyecto from '#models/proyecto'
import AsignacionService from '#services/asignacion_service'
import { propuestaAsignacionValidator } from '#validators/asignacion'

export default class AsignacionController {
  private asignacionService = new AsignacionService()

  private async cargarProyectosConRequerimientos() {
    const proyectos = await Proyecto.query()
      .preload('requerimientos', (q) => q.orderBy('id', 'asc'))
      .preload('asignaciones')
      .orderBy('id', 'desc')

    return proyectos.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      presupuesto: Number(p.presupuesto),
      fechaLimite: p.fechaLimite ? p.fechaLimite.toFormat('yyyy-MM-dd') : '',
      estado: p.estado,
      requerimientos: p.requerimientos.map((r) => ({
        id: r.id,
        rolRequerido: r.rolRequerido,
        horasEstimadas: Number(r.horasEstimadas),
      })),
      tieneAsignacionesGuardadas: p.asignaciones.length > 0,
    }))
  }

  async index({ request, inertia }: HttpContext) {
    const proyectos = await this.cargarProyectosConRequerimientos()
    const queryProyectoId = Number(request.input('proyecto_id'))
    const proyectoSeleccionadoId =
      Number.isInteger(queryProyectoId) && proyectos.some((p) => p.id === queryProyectoId)
        ? queryProyectoId
        : ''

    return inertia.render('admin/asignacion/index', {
      proyectos,
      proyectoSeleccionadoId,
      propuesta: null,
    })
  }

  async generar({ request, inertia }: HttpContext) {
    const payload = await request.validateUsing(propuestaAsignacionValidator)
    const { propuesta } = await this.asignacionService.generarPropuestaPorProyecto(
      payload.proyecto_id
    )
    const proyectos = await this.cargarProyectosConRequerimientos()

    return inertia.render('admin/asignacion/index', {
      proyectos,
      proyectoSeleccionadoId: payload.proyecto_id,
      propuesta,
    })
  }

  async aprobar({ request, response, session }: HttpContext) {
    const payload = await request.validateUsing(propuestaAsignacionValidator)
    const resultado = await this.asignacionService.aprobarPropuesta(payload.proyecto_id)

    if (!resultado.ok) {
      session.flash('error', resultado.mensaje)
      return response.redirect(`/admin/asignacion?proyecto_id=${payload.proyecto_id}`)
    }

    session.flash('success', resultado.mensaje)
    return response.redirect(`/admin/asignacion?proyecto_id=${payload.proyecto_id}`)
  }

  async rechazar({ response, session }: HttpContext) {
    session.flash('success', 'Propuesta rechazada. No se guardaron cambios en la base de datos.')
    return response.redirect('/admin/asignacion')
  }
}
