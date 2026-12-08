import { BaseSeeder } from '@adonisjs/lucid/seeders'
import User from '#models/user'
import env from '#start/env'

export default class extends BaseSeeder {
  async run() {
    const email = env.get('RRHH_EMAIL')
    const password = env.get('RRHH_PASSWORD')

    if (!email || !password) {
      console.log(
        '[RrhhSeeder] Variables RRHH_EMAIL o RRHH_PASSWORD no definidas. Se omite la creación del usuario rrhh.'
      )
      return
    }

    const user = await User.findBy('email', email)
    if (user) {
      user.fullName = 'Recursos Humanos'
      user.rol = 'rrhh'
      await user.save()
    } else {
      await User.create({
        email,
        password,
        fullName: 'Recursos Humanos',
        rol: 'rrhh',
      })
    }
  }
}
