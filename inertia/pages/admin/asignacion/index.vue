<script setup>
import { computed, watch } from 'vue'
import { useForm, router } from '@inertiajs/vue3'
import AdminLayout from '~/layouts/AdminLayout.vue'

const props = defineProps({
  proyectos: {
    type: Array,
    default: () => [],
  },
  proyectoSeleccionadoId: {
    type: [Number, String],
    default: '',
  },
  propuesta: {
    type: Object,
    default: null,
  },
})

const formGenerar = useForm({
  proyecto_id: props.proyectoSeleccionadoId || '',
})

const formDecision = useForm({
  proyecto_id: props.propuesta?.proyectoId || props.proyectoSeleccionadoId || '',
})

watch(
  () => props.proyectoSeleccionadoId,
  (nuevoId) => {
    formGenerar.proyecto_id = nuevoId || ''
  }
)

watch(
  () => props.propuesta,
  (nuevaPropuesta) => {
    formDecision.proyecto_id = nuevaPropuesta?.proyectoId || formGenerar.proyecto_id || ''
  }
)

const proyectoActual = computed(() => {
  if (!formGenerar.proyecto_id) return null
  return props.proyectos.find((p) => Number(p.id) === Number(formGenerar.proyecto_id)) || null
})

const formatearUSD = (valor) => {
  const numero = Number(valor || 0)
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numero)
}

const etiquetaEstado = (estado) => {
  if (estado === 'regular') return 'Regular (sin horas extra)'
  if (estado === 'con_horas_extra') return 'Con horas extra (cuello de botella)'
  if (estado === 'inviable') return 'INVIABLE'
  return estado
}

const generarPropuesta = () => {
  formGenerar.post('/admin/asignacion/generar', {
    preserveScroll: true,
  })
}

const aprobarPropuesta = () => {
  if (!props.propuesta || props.propuesta.estado === 'inviable') return
  formDecision.proyecto_id = props.propuesta.proyectoId
  formDecision.post('/admin/asignacion/aprobar', {
    preserveScroll: true,
  })
}

const rechazarPropuesta = () => {
  router.post('/admin/asignacion/rechazar')
}
</script>

<template>
  <AdminLayout titulo="Propuesta de Asignación">
    <h2>Motor de Asignación de Personal</h2>
    <p style="margin-top: 0; margin-bottom: 20px;">
      Selecciona un proyecto para analizar sus requerimientos, calcular la disponibilidad del equipo y proyectar los costos y el margen.
    </p>

    <!-- PANEL 1: REQUERIMIENTOS DEL PROYECTO -->
    <section class="panel-box">
      <h3 class="panel-title">1. Requerimientos del Proyecto</h3>

      <form novalidate @submit.prevent="generarPropuesta" class="selector-row">
        <div class="form-group" style="margin-bottom: 0; flex: 1; max-width: 450px;">
          <label for="proyecto_id" class="form-label">Proyecto:</label>
          <select id="proyecto_id" v-model="formGenerar.proyecto_id" class="form-select">
            <option value="" disabled>-- Seleccione un proyecto --</option>
            <option v-for="p in proyectos" :key="p.id" :value="p.id">
              {{ p.nombre }} ({{ p.estado }})
            </option>
          </select>
          <span v-if="formGenerar.errors.proyecto_id" class="form-error">
            {{ formGenerar.errors.proyecto_id }}
          </span>
        </div>

        <div style="align-self: flex-end;">
          <button
            type="submit"
            class="btn-primary"
            :disabled="formGenerar.processing || !formGenerar.proyecto_id"
          >
            {{ formGenerar.processing ? 'Generando...' : 'Generar propuesta' }}
          </button>
        </div>
      </form>

      <div v-if="proyectoActual" style="margin-top: 16px;">
        <div class="meta-grid">
          <div><strong>Presupuesto:</strong> {{ formatearUSD(proyectoActual.presupuesto) }}</div>
          <div><strong>Fecha Límite:</strong> {{ proyectoActual.fechaLimite }}</div>
          <div><strong>Estado:</strong> {{ proyectoActual.estado }}</div>
          <div>
            <strong>Asignación previa:</strong>
            {{ proyectoActual.tieneAsignacionesGuardadas ? 'Sí (se reemplazará al aprobar)' : 'Sin asignaciones guardadas' }}
          </div>
        </div>

        <table class="admin-table" style="margin-top: 12px; margin-bottom: 0;">
          <thead>
            <tr>
              <th>Rol Requerido</th>
              <th style="width: 180px;">Horas Estimadas</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!proyectoActual.requerimientos || proyectoActual.requerimientos.length === 0">
              <td colspan="2" style="text-align: center;">
                Este proyecto no tiene requerimientos registrados.
              </td>
            </tr>
            <tr v-for="req in proyectoActual.requerimientos" :key="req.id">
              <td>{{ req.rolRequerido }}</td>
              <td>{{ req.horasEstimadas }} hrs</td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>

    <!-- RESULTADO DE LA PROPUESTA (PANELES 2 Y 3) -->
    <div v-if="propuesta" class="propuesta-grid">
      <!-- PANEL 2: EQUIPO SUGERIDO -->
      <section class="panel-box">
        <div class="panel-header-inline">
          <h3 class="panel-title" style="margin: 0;">2. Equipo Sugerido</h3>
          <span class="estado-badge">
            Estado: {{ etiquetaEstado(propuesta.estado) }}
          </span>
        </div>

        <p style="margin: 8px 0 12px 0; font-size: 13px;">
          Proyecto: <strong>{{ propuesta.proyectoNombre }}</strong> |
          Días restantes: <strong>{{ propuesta.diasRestantes }}</strong> |
          Días laborables: <strong>{{ propuesta.diasLaborables }}</strong> |
          Tope extra por desarrollador: <strong>{{ propuesta.topeExtraPorDesarrollador }} hrs</strong>
        </p>

        <!-- Mensaje destacado para propuesta inviable -->
        <div v-if="propuesta.estado === 'inviable'" class="warning-box warning-strong">
          <strong>PROPUESTA INVIABLE:</strong> No es posible cubrir todos los requerimientos antes de la fecha límite, incluso utilizando horas extra dentro del tope permitido. Esta propuesta no se puede aprobar.
        </div>

        <!-- Advertencias de cuello de botella u otros avisos -->
        <div v-if="propuesta.advertencias && propuesta.advertencias.length > 0" class="warning-box">
          <strong>Advertencias:</strong>
          <ul style="margin: 6px 0 0 18px; padding: 0;">
            <li v-for="(adv, idx) in propuesta.advertencias" :key="idx">
              {{ adv }}
            </li>
          </ul>
        </div>

        <table class="admin-table" style="margin-bottom: 0;">
          <thead>
            <tr>
              <th>Desarrollador</th>
              <th>Rol</th>
              <th>H. Normales</th>
              <th>H. Extra</th>
              <th>Tarifa Normal</th>
              <th>Tarifa Extra</th>
              <th>Costo</th>
            </tr>
          </thead>
          <tbody>
            <tr v-if="!propuesta.asignaciones || propuesta.asignaciones.length === 0">
              <td colspan="7" style="text-align: center;">
                No hay asignaciones sugeridas para este proyecto.
              </td>
            </tr>
            <tr v-for="item in propuesta.asignaciones" :key="item.desarrolladorId">
              <td><strong>{{ item.desarrollador }}</strong></td>
              <td>{{ item.rol }}</td>
              <td>{{ item.horasNormales }} hrs</td>
              <td>
                <strong v-if="item.horasExtra > 0">{{ item.horasExtra }} hrs</strong>
                <span v-else>0 hrs</span>
              </td>
              <td>{{ formatearUSD(item.costoHoraNormal) }}/h</td>
              <td>{{ formatearUSD(item.costoHoraExtra) }}/h</td>
              <td><strong>{{ formatearUSD(item.costo) }}</strong></td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- PANEL 3: PROYECCIÓN FINANCIERA -->
      <section class="panel-box">
        <h3 class="panel-title">3. Proyección Financiera</h3>

        <div v-if="propuesta.estado === 'inviable'" class="warning-box">
          La propuesta es <strong>inviable</strong>, por lo que no se calcula proyección de rentabilidad ni se habilita la aprobación.
        </div>

        <div v-else>
          <div v-if="propuesta.margenNegativo" class="warning-box warning-strong">
            <strong>ALERTA DE MARGEN NEGATIVO:</strong> El costo total proyectado supera el presupuesto del proyecto.
          </div>

          <table class="admin-table" style="margin-top: 8px; margin-bottom: 16px;">
            <tbody>
              <tr>
                <td>Costo en horas normales</td>
                <td style="text-align: right;">{{ formatearUSD(propuesta.costoHorasNormales) }}</td>
              </tr>
              <tr>
                <td>Costo en horas extra</td>
                <td style="text-align: right;">{{ formatearUSD(propuesta.costoHorasExtra) }}</td>
              </tr>
              <tr>
                <td><strong>Costo total proyectado</strong></td>
                <td style="text-align: right;"><strong>{{ formatearUSD(propuesta.costoTotal) }}</strong></td>
              </tr>
              <tr>
                <td>Presupuesto del proyecto</td>
                <td style="text-align: right;">{{ formatearUSD(propuesta.presupuesto) }}</td>
              </tr>
              <tr>
                <td><strong>Margen proyectado</strong></td>
                <td style="text-align: right;"><strong>{{ formatearUSD(propuesta.margen) }}</strong></td>
              </tr>
              <tr>
                <td><strong>Porcentaje de margen</strong></td>
                <td style="text-align: right;"><strong>{{ propuesta.porcentaje }}%</strong></td>
              </tr>
              <tr>
                <td>Indicador de rentabilidad</td>
                <td style="text-align: right;">
                  <strong>{{ propuesta.rentable ? 'Rentable' : 'No rentable (Margen negativo)' }}</strong>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Botones de Aprobar / Rechazar -->
        <div class="decision-bar">
          <button
            v-if="propuesta.estado !== 'inviable'"
            type="button"
            class="btn-primary"
            :disabled="formDecision.processing"
            @click="aprobarPropuesta"
          >
            {{
              formDecision.processing
                ? 'Guardando...'
                : propuesta.estado === 'con_horas_extra'
                  ? 'Aprobar horas extra'
                  : 'Aprobar propuesta'
            }}
          </button>

          <button
            v-else
            type="button"
            class="btn-disabled"
            disabled
          >
            No se puede aprobar (Inviable)
          </button>

          <button
            type="button"
            class="btn-secondary"
            :disabled="formDecision.processing"
            @click="rechazarPropuesta"
          >
            Rechazar propuesta
          </button>
        </div>
      </section>
    </div>
  </AdminLayout>
</template>

<style scoped>
.panel-box {
  border: 1px solid #cccccc;
  padding: 16px;
  margin-bottom: 20px;
  background: #ffffff;
}

.panel-title {
  margin: 0 0 12px 0;
  font-size: 16px;
  font-weight: bold;
  border-bottom: 1px solid #cccccc;
  padding-bottom: 6px;
}

.panel-header-inline {
  display: flex;
  justify-content: space-between;
  align-items: center;
  border-bottom: 1px solid #cccccc;
  padding-bottom: 6px;
  margin-bottom: 12px;
  gap: 12px;
  flex-wrap: wrap;
}

.panel-header-inline .panel-title {
  border-bottom: none;
  padding-bottom: 0;
}

.estado-badge {
  border: 1px solid #000000;
  padding: 2px 8px;
  font-size: 12px;
  font-weight: bold;
  background: #ffffff;
}

.selector-row {
  display: flex;
  gap: 12px;
  align-items: flex-end;
  flex-wrap: wrap;
}

.meta-grid {
  display: flex;
  gap: 20px;
  flex-wrap: wrap;
  padding: 8px 10px;
  border: 1px solid #cccccc;
  background: #f7f7f7;
  font-size: 13px;
}

.propuesta-grid {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.warning-box {
  border: 1px solid #999999;
  padding: 10px 12px;
  margin-bottom: 12px;
  background: #ffffff;
  font-size: 13px;
}

.warning-strong {
  border: 2px solid #000000;
}

.decision-bar {
  margin-top: 16px;
  padding-top: 12px;
  border-top: 1px solid #cccccc;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.btn-disabled {
  background: #ffffff;
  color: #666666;
  border: 1px solid #999999;
  padding: 6px 14px;
  font-size: 14px;
  cursor: not-allowed;
}
</style>
