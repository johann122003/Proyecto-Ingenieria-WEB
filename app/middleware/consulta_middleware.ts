import type { HttpContext } from '@adonisjs/core/http'
import type { NextFn } from '@adonisjs/core/types/http'
import type { Authenticators } from '@adonisjs/auth/types'

/**
 * Middleware que permite el acceso de solo lectura al panel /consulta
 * únicamente a usuarios autenticados con rol admin o rrhh.
 */
export default class ConsultaMiddleware {
  redirectTo = '/login'

  async handle(
    ctx: HttpContext,
    next: NextFn,
    options: { guards?: (keyof Authenticators)[] } = {}
  ) {
    await ctx.auth.authenticateUsing(options.guards, { loginRoute: this.redirectTo })

    const user = ctx.auth.user
    const rol = user?.rol || ''
    if (!user || (rol !== 'admin' && rol !== 'rrhh')) {
      return ctx.response
        .status(403)
        .send('Acceso denegado: se requieren permisos de administración o recursos humanos.')
    }

    return next()
  }
}
