<script setup>
import { computed } from 'vue'
import { Link, usePage, router } from '@inertiajs/vue3'

defineProps({
  cargaDesarrolladores: {
    type: Array,
    default: () => [],
  },
  proyectosEnCurso: {
    type: Array,
    default: () => [],
  },
  rentabilidadGeneral: {
    type: Object,
    default: () => ({
      totalProyectosEnCurso: 0,
      proyectosConAsignacion: 0,
      presupuestoTotal: 0,
      costoTotalAsignado: 0,
      margenGeneral: 0,
      porcentajeGeneral: 0,
      rentable: true,
    }),
  },
})

const page = usePage()
const usuario = computed(() => page.props.user || {})
const esAdmin = computed(() => usuario.value.rol === 'admin')

const formatearUSD = (valor) => {
  const numero = Number(valor || 0)
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numero)
}

const logout = () => {
  router.post('/logout')
}
</script>

<template>
  <div class="consulta-container">
    <header class="consulta-header">
      <div class="header-top">
        <h1 class="header-title">ERP - Panel de Consulta (Solo Lectura)</h1>
        <button type="button" @click="logout" class="btn-logout">
          Cerrar Sesión
        </button>
      </div>

      <nav class="consulta-nav">
        <Link href="/consulta" class="nav-link">Consulta General</Link>
        <template v-if="esAdmin">
          <span class="nav-separator">|</span>
          <Link href="/admin" class="nav-link">Inicio Admin</Link>
          <Link href="/admin/asignacion" class="nav-link">Asignación</Link>
          <Link href="/admin/desarrolladores" class="nav-link">Desarrolladores</Link>
          <Link href="/admin/proyectos" class="nav-link">Proyectos</Link>
        </template>
        <span class="nav-separator">|</span>
        <Link href="/dashboard" class="nav-link">Ir a Dashboard</Link>
      </nav>
    </header>

    <main>
      <p style="margin-top: 0; margin-bottom: 20px;">
        Vista de solo lectura para seguimiento de proyectos en curso, carga horaria del equipo y rentabilidad general.
        Usuario: <strong>{{ usuario.fullName || usuario.email || 'Usuario' }}</strong>
        (Rol: <strong>{{ usuario.rol || 'rrhh' }}</strong>).
      </p>

      <!-- SECCIÓN 1: RENTABILIDAD GENERAL -->
      <section class="consulta-panel">
        <h2 class="section-title">1. Rentabilidad General</h2>

        <table class="consulta-table">
          <thead>
            <tr>
              <th>Proyectos en Curso</th>
              <th>Con Asignación</th>
              <th>Presupuesto Total</th>
              <th>Costo Asignado</th>
              <th>Margen General</th>
              <th>Rentabilidad</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{{ rentabilidadGeneral.totalProyectosEnCurso }}</td>
              <td>{{ rentabilidadGeneral.proyectosConAsignacion }}</td>
              <td>{{ formatearUSD(rentabilidadGeneral.presupuestoTotal) }}</td>
              <td>{{ formatearUSD(rentabilidadGeneral.costoTotalAsignado) }}</td>
              <td><strong>{{ formatearUSD(rentabilidadGeneral.margenGeneral) }}</strong></td>
              <td>
                <strong>{{ rentabilidadGeneral.porcentajeGeneral }}%</strong>
                ({{ rentabilidadGeneral.rentable ? 'Rentable' : 'Margen negativo' }})
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- SECCIÓN 2: PROYECTOS EN CURSO -->
      <section class="consulta-panel">
        <h2 class="section-title">2. Proyectos en Curso</h2>

        <table class="consulta-table">
          <thead>
            <tr>
              <th>Proyecto</th>
              <th>Estado</th>
              <th>Fecha Límite</th>
              <th>Presupuesto</th>
              <th>Costo Asignado</th>
              <th>Horas (Normal / Extra)</th>
              <th>Margen</th>
              <th>% Margen</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="proyectosEnCurso.length === 0">
              <td colspan="8" style="text-align: center;">
                No hay proyectos activos en este momento.
              </td>
            </tr>
            <tr v-for="proy in proyectosEnCurso" :key="proy.id">
              <td><strong>{{ proy.nombre }}</strong></td>
              <td>{{ proy.estado }}</td>
              <td>{{ proy.fechaLimite }}</td>
              <td>{{ formatearUSD(proy.presupuesto) }}</td>
              <td>{{ formatearUSD(proy.costoAsignado) }}</td>
              <td>{{ proy.horasNormales }} h / {{ proy.horasExtras }} h</td>
              <td><strong>{{ formatearUSD(proy.margen) }}</strong></td>
              <td>
                <strong>{{ proy.porcentajeMargen }}%</strong>
                <span v-if="!proy.rentable"> (Negativo)</span>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- SECCIÓN 3: CARGA POR DESARROLLADOR -->
      <section class="consulta-panel">
        <h2 class="section-title">3. Asignaciones por Desarrollador</h2>

        <table class="consulta-table">
          <thead>
            <tr>
              <th>Desarrollador</th>
              <th>Rol Principal</th>
              <th>Contrato</th>
              <th>Proyectos Asignados y Horas</th>
              <th>Total Horas</th>
              <th>Costo Total</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="cargaDesarrolladores.length === 0">
              <td colspan="6" style="text-align: center;">
                No hay desarrolladores registrados.
              </td>
            </tr>
            <tr v-for="dev in cargaDesarrolladores" :key="dev.id">
              <td><strong>{{ dev.nombre }}</strong></td>
              <td>{{ dev.rolPrincipal }}</td>
              <td>{{ dev.horasContrato }} h/mes</td>
              <td>
                <ul v-if="dev.proyectos && dev.proyectos.length > 0" class="dev-projects-list">
                  <li v-for="p in dev.proyectos" :key="p.asignacionId">
                    <strong>{{ p.proyectoNombre }}</strong> ({{ p.proyectoEstado }}):
                    {{ p.horasNormales }} h normales
                    <span v-if="p.horasExtras > 0"> + {{ p.horasExtras }} h extra</span>
                  </li>
                </ul>
                <span v-else>Sin proyectos asignados</span>
              </td>
              <td>
                <strong>{{ dev.totalHoras }} h</strong>
                <div style="font-size: 12px;">
                  ({{ dev.totalHorasNormales }} N / {{ dev.totalHorasExtras }} E)
                </div>
              </td>
              <td>{{ formatearUSD(dev.totalCosto) }}</td>
            </tr>
          </tbody>
        </table>
      </section>
    </main>
  </div>
</template>

<style scoped>
.consulta-container {
  max-width: 1050px;
  margin: 0 auto;
  padding: 24px;
  background-color: #ffffff;
  color: #000000;
  font-family: Arial, Helvetica, sans-serif;
  font-size: 14px;
  line-height: 1.5;
}

.consulta-header {
  border-bottom: 1px solid #cccccc;
  padding-bottom: 16px;
  margin-bottom: 24px;
}

.header-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
}

.header-title {
  margin: 0;
  font-size: 22px;
  font-weight: bold;
}

.btn-logout {
  background: #ffffff;
  color: #000000;
  border: 1px solid #000000;
  padding: 6px 12px;
  cursor: pointer;
  font-size: 13px;
}

.btn-logout:hover {
  background: #f0f0f0;
}

.consulta-nav {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}

.nav-link {
  color: #000000;
  text-decoration: underline;
  font-size: 14px;
}

.nav-separator {
  color: #999999;
}

.consulta-panel {
  border: 1px solid #cccccc;
  padding: 16px;
  margin-bottom: 20px;
  background: #ffffff;
}

.section-title {
  margin: 0 0 12px 0;
  font-size: 16px;
  font-weight: bold;
  border-bottom: 1px solid #cccccc;
  padding-bottom: 6px;
}

.consulta-table {
  width: 100%;
  border-collapse: collapse;
  border: 1px solid #cccccc;
  margin-top: 8px;
}

.consulta-table th,
.consulta-table td {
  border: 1px solid #cccccc;
  padding: 8px 10px;
  text-align: left;
  vertical-align: top;
}

.consulta-table th {
  background-color: #f7f7f7;
  font-weight: bold;
}

.dev-projects-list {
  margin: 0;
  padding-left: 16px;
}
</style>
