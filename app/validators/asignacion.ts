import vine, { SimpleMessagesProvider } from '@vinejs/vine'

/**
 * Validador para generar, aprobar o rechazar una propuesta de asignación.
 * Solo acepta proyecto_id y valida que exista en la tabla proyectos.
 */
export const propuestaAsignacionValidator = vine.compile(
  vine.object({
    proyecto_id: vine
      .number()
      .withoutDecimals()
      .positive()
      .exists({ table: 'proyectos', column: 'id' }),
  })
)

propuestaAsignacionValidator.messagesProvider = new SimpleMessagesProvider({
  'proyecto_id.required': 'Debe seleccionar un proyecto.',
  'proyecto_id.number': 'El proyecto seleccionado no es válido.',
  'proyecto_id.positive': 'El proyecto seleccionado no es válido.',
  'proyecto_id.withoutDecimals': 'El proyecto seleccionado no es válido.',
  'proyecto_id.exists': 'El proyecto seleccionado no existe en el sistema.',
})
