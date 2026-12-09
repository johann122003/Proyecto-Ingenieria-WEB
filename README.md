# Analizador de Asignacion para Arquitectura de Software

ERP interno para la gestion de desarrolladores, requerimientos tecnicos, proyectos, asignacion automatizada de personal y presupuestos.

## Enlace del Proyecto Desplegado en Produccion

https://proyecto-ingenieria-web-57k6.onrender.com

## Enlace del Video Demostrativo

https://youtu.be/qgyqcjW_xZI

## Ultima Version v3.0.0
https://github.com/johann122003/Proyecto-Ingenieria-WEB/releases/tag/v3.0.0

## Segunda Version v2.0.0
https://github.com/johann122003/Proyecto-Ingenieria-WEB/releases/tag/v2.0.0

## Primera Version v1.0.0
https://github.com/johann122003/Proyecto-Ingenieria-WEB/releases/tag/v1.0.0

---

## Descripcion General del Proyecto

Este sistema corresponde al ERP disenado para empresas de consultoria y desarrollo de software. Su objetivo central consiste en centralizar la gestion de los recursos humanos tecnicos, sus costos por hora, sus habilidades, los requerimientos de los proyectos corporativos y el motor de asignacion que proyecta equipos y rentabilidad.

---

## Motor de Asignacion del Core y Reglas de Negocio

El core del sistema esta implementado en el servicio app/services/asignacion_service.ts como una funcion pura desacoplada de la base de datos para pruebas unitarias, junto con una capa de persistencia llamada desde el controlador delgado app/controllers/admin/asignacion_controller.ts bajo la ruta /admin/asignacion.

Las reglas de negocio aplicadas por el motor son las siguientes:

1. Lectura de requerimientos:
   El algoritmo recibe el identificador del proyecto elegido desde un desplegable y carga sus requerimientos de rol y horas estimadas junto con el presupuesto y la fecha limite.

2. Mapeo de disponibilidad:
   Por cada requerimiento filtra los desarrolladores cuyo rol principal coincida exactamente con el rol requerido. Las horas ocupadas de un desarrollador son la suma de horas normales mas horas extras en otros proyectos activos con estado En Progreso o Planificacion. La capacidad hasta la fecha limite se calcula como horas de contrato multiplicadas por la fraccion de mes restante, definida como dias restantes divididos entre 30 con minimo 0. Las horas libres equivalen a la capacidad menos las horas ocupadas con minimo 0. Dentro de una misma propuesta se descuenta lo ya asignado en requerimientos previos para evitar sobreasignacion.

3. Asignacion regular:
   Las horas estimadas se cubren primero con horas normales, ordenando los desarrolladores candidatos de menor a mayor costo por hora normal hasta agotar sus horas libres.

4. Cuello de botella y horas extra:
   Si despues de agotar las horas libres aun faltan horas por cubrir, el motor propone horas extra a los mismos desarrolladores del rol, ordenandolos de menor a mayor costo por hora extra y respetando un tope maximo de 2 horas extra por cada dia laborable hasta la fecha limite por desarrollador. Si aun con horas extra no se logran cubrir todas las horas solicitadas, la propuesta se clasifica como inviable, no se calcula rentabilidad y no se permite su aprobacion.

5. Proyeccion financiera:
   El costo total corresponde a la suma de horas normales por tarifa normal mas horas extra por tarifa extra. El margen es el presupuesto menos el costo total, y el porcentaje de margen se obtiene al dividir el margen entre el presupuesto multiplicado por 100. Si el margen resulta menor a 0, el sistema emite una alerta de margen negativo.

6. Aprobacion y rechazo seguro:
   Al aprobar una propuesta viable, el servidor recalcula toda la asignacion por su cuenta sin confiar en calculos enviados desde el navegador y guarda el resultado en la tabla asignaciones dentro de una transaccion de base de datos, reemplazando las asignaciones previas de ese proyecto. Al rechazar la propuesta, no se modifica ningun dato.

---

## Como Probar Cada Escenario de Demostracion

Los seeders idempotentes cargan proyectos de demostracion con fechas relativas al dia actual para probar los tres resultados del motor en /admin/asignacion:

1. Escenario regular sin horas extra:
   Seleccionar el proyecto Demo regular y presionar Generar propuesta. Cuenta con requerimientos de 40 horas de Desarrollador React y 20 horas de Backend Node.js con fecha limite a 30 dias. El motor cubre todo con tarifa normal, sin horas extra y con margen positivo.

2. Escenario con cuello de botella y horas extra:
   El seeder crea previamente el proyecto activo Demo carga base activa con asignaciones guardadas que ocupan 145 horas de David Morales y 150 horas de Valeria Castro en el rol Fullstack. Al seleccionar el proyecto Demo con horas extra con 40 horas requeridas de Fullstack y 20 horas de Backend Node.js a 30 dias, las 25 horas libres de Fullstack se agotan y el motor propone 15 horas extra para David Morales, mostrando la advertencia de cuello de botella y el boton Aprobar horas extra.

3. Escenario inviable:
   Seleccionar el proyecto Demo inviable con 200 horas requeridas de Fullstack y fecha limite a 10 dias. Ni la capacidad normal ni el tope de horas extra por dia laborable alcanzan para cubrir la demanda, por lo que el motor marca la propuesta como inviable, omite el calculo de rentabilidad y bloquea el boton de aprobacion.

---

## Panel de Consulta de Solo Lectura y Rol RRHH

El sistema incluye un panel de consulta de solo lectura en la ruta /consulta, protegido en el servidor por el middleware app/middleware/consulta_middleware.ts que autoriza unicamente a los roles admin y rrhh.

En esta vista se muestran tres bloques informativos sin opciones de edicion:

1. Rentabilidad general consolidada de los proyectos en curso.
2. Listado de proyectos en curso con presupuesto, costo asignado, horas normales, horas extra, margen y porcentaje.
3. Carga horaria por desarrollador indicando en que proyectos participa, cuantas horas tiene asignadas y su costo acumulado.

El acceso al panel /admin continua siendo exclusivo para el rol admin. El seeder database/seeders/rrhh_seeder.ts crea o actualiza de forma idempotente el usuario de Recursos Humanos con rol rrhh solo cuando las variables RRHH_EMAIL y RRHH_PASSWORD estan definidas en el entorno; si no existen, el seeder lo indica en consola y continua sin fallar.

---

## Arquitectura y Patron MVC

La aplicacion implementa el patron Modelo Vista Controlador respetando una clara separacion de responsabilidades:

1. Modelos:
   Ubicados en el directorio app/models. Utilizan el ORM Lucid para definir el mapeo relacional de datos, las relaciones hasMany, belongsTo, manyToMany con tabla pivote, y la conexion a PostgreSQL.

2. Servicios:
   Ubicados en el directorio app/services. Encapsulan la logica del algoritmo de asignacion y las transacciones del core.

3. Controladores:
   Ubicados en el directorio app/controllers/admin y app/controllers/consulta_controller.ts. Coordinan las solicitudes HTTP, validan los datos de entrada y envian la informacion hacia las vistas.

4. Vistas:
   Ubicadas en el directorio inertia/pages/admin y inertia/pages/consulta. Implementadas con componentes Vue 3 que son renderizados hacia el cliente por medio del adaptador de Inertia.js, conservando el renderizado de aplicacion de pagina unica sin recargar la ventana.

---

## Stack Tecnologico

- Servidor y backend: AdonisJS version 6 bajo Node.js
- Lenguaje: TypeScript
- Frontend: Vue 3 con Composition API y script setup
- Puente de comunicacion: Inertia.js
- Motor de base de datos: PostgreSQL sobre la nube de Neon
- Capa ORM: Lucid ORM
- Validador de esquemas: VineJS
- Pruebas unitarias: Japa
- Bundler y compilador de assets: Vite version 8
- Entorno de despliegue: Render Web Service

---

## Diagrama Entidad Relacion

```mermaid
erDiagram
    USERS {
        int id PK
        string full_name
        string email
        string password
        string rol
    }
    PROYECTOS {
        int id PK
        string nombre
        decimal presupuesto
        date fecha_limite
        string estado
    }
    REQUERIMIENTOS {
        int id PK
        int proyecto_id FK
        string rol_requerido
        int horas_estimadas
    }
    DESARROLLADORES {
        int id PK
        string nombre
        string rol_principal
        decimal costo_hora_normal
        decimal costo_hora_extra
        int horas_contrato
    }
    HABILIDADES {
        int id PK
        string nombre
    }
    DESARROLLADOR_HABILIDAD {
        int desarrollador_id PK_FK
        int habilidad_id PK_FK
        string nivel
    }
    ASIGNACIONES {
        int id PK
        int proyecto_id FK
        int desarrollador_id FK
        decimal horas_normales
        decimal horas_extras
        decimal costo_total
    }

    PROYECTOS ||--o{ REQUERIMIENTOS : contiene
    PROYECTOS ||--o{ ASIGNACIONES : recibe
    DESARROLLADORES ||--o{ ASIGNACIONES : participa
    DESARROLLADORES ||--o{ DESARROLLADOR_HABILIDAD : posee
    HABILIDADES ||--o{ DESARROLLADOR_HABILIDAD : asignada
```

---

## Modulos y CRUDs del Panel de Administracion

El panel administrativo se encuentra bajo el prefijo de rutas /admin y cuenta con una interfaz sobria en blanco y negro, sin gradientes, sin animaciones ni librerias externas de diseno:

1. Desarrolladores:
   Registro de nombre, rol principal seleccionado de la lista estandar, costo por hora regular, costo por hora extra y horas de contrato mensual. Incluye tabla para asignar habilidades y niveles.

2. Habilidades:
   Catalogo unico de destrezas tecnologicas requeridas por la empresa.

3. Proyectos:
   Administracion de nombre, presupuesto total en dolares, fecha limite de entrega y estado del proyecto.

4. Requerimientos:
   Definicion de las horas estimadas por rol requerido para cada proyecto.

5. Asignacion:
   Motor del core bajo /admin/asignacion con seleccion de proyecto, tabla de requerimientos, propuesta de equipo sugerido, proyeccion financiera y botones de aprobacion y rechazo.

---

## Validaciones de Backend con VineJS

Todas las peticiones enviadas desde los formularios pasan por validadores estrictos en el servidor antes de tocar la base de datos:

1. Desarrolladores:
   - Costo por hora normal: Debe ser un numero mayor a 0.
   - Costo por hora extra: Debe ser un numero mayor o igual al costo por hora normal.
   - Horas de contrato: Debe ser un numero entero mayor a 0, sin decimales.

2. Proyectos:
   - Presupuesto: Debe ser un numero mayor a 0.
   - Fecha limite: Debe ser igual o posterior a la fecha actual, impidiendo fechas del pasado.

3. Requerimientos:
   - Horas estimadas: Debe ser un numero entero mayor a 0, sin decimales.
   - Proyecto: Debe existir obligatoriamente en la tabla proyectos.

4. Propuesta de asignacion:
   - Proyecto seleccionado: Debe recibirse un proyecto_id entero positivo existente en la tabla proyectos.

5. Respuestas de error:
   Los mensajes de validacion se transmiten en espanol al frontend y se despliegan directamente debajo del campo correspondiente.

---

## Dropdowns Dependientes y Selects de Llaves Foraneas

Para garantizar la integridad referencial y mejorar la experiencia de usuario:

1. Ausencia de inputs manuales:
   Ningun formulario solicita digitar llaves foraneas o identificadores numericos a mano. Los proyectos se eligen por su nombre en un elemento select y los roles provienen de la lista estandar ROLES_DISPONIBLES.

2. Dropdown dependiente con watch en Vue:
   En la vista de asignacion de habilidades, el usuario elige primero un rol principal. Al cambiar dicho valor, un observador watch ejecuta una llamada fetch asincrona al endpoint JSON /admin/api/desarrolladores-por-rol?rol=valor. El segundo desplegable de desarrolladores se desbloquea y se llena exclusivamente con los profesionales que cumplen dicho rol, permitiendo luego fijar la habilidad y el nivel de dominio sin margen de error.

---

## Seguridad y Control de Acceso

1. Autenticacion base:
   Permite el inicio de sesion y registro de usuarios estandar con contrasenas encriptadas.

2. Middleware Admin:
   Intercepta todas las solicitudes hacia el prefijo /admin. Si un usuario no autenticado o con rol distinto a admin intenta acceder, el servidor retorna codigo de estado 403 Forbidden o lo redirige al inicio, protegiendo los datos estrategicos.

3. Middleware Consulta:
   Intercepta las solicitudes hacia /consulta y valida en el servidor que el usuario autenticado posea rol admin o rrhh.

---

## Administrador de Prueba

El sistema cuenta con un seeder que configura de forma idempotente al usuario administrador:

- Correo: admin@example.com
- Clave: Admin123456
- Rol: admin

Para habilitar el usuario de Recursos Humanos con rol rrhh, define las variables RRHH_EMAIL y RRHH_PASSWORD en tu archivo .env o en Render y ejecuta el seeder.

---

## Variables de Entorno

El archivo .env debe contener las siguientes variables para su correcto funcionamiento:

- NODE_ENV: Entorno de ejecucion, development o production.
- HOST: Direccion de escucha del servidor, localhost en local o 0.0.0.0 en Render.
- PORT: Puerto de red para el servidor HTTP.
- APP_KEY: Llave criptografica generada por AdonisJS.
- LOG_LEVEL: Nivel de detalle del registrador de eventos, por ejemplo info.
- SESSION_DRIVER: Metodo de persistencia de sesion, por ejemplo cookie.
- DATABASE_URL: Cadena de conexion completa a PostgreSQL Neon con parametro sslmode require.
- ADMIN_EMAIL: Correo electronico para el usuario administrador del seeder.
- ADMIN_PASSWORD: Clave de acceso para el usuario administrador del seeder.
- RRHH_EMAIL: Correo electronico opcional para el usuario de consulta con rol rrhh.
- RRHH_PASSWORD: Clave de acceso opcional para el usuario de consulta con rol rrhh.

---

## Instalacion y Ejecucion Local

1. Clonar el repositorio:
   git clone https://github.com/johann122003/Proyecto-Ingenieria-WEB.git
   cd Proyecto-Ingenieria-WEB

2. Instalar dependencias del proyecto:
   npm install

3. Configurar el entorno:
   Copiar el archivo .env.example como .env y rellenar las credenciales correspondientes.
   Generar una clave de aplicacion con el comando:
   node ace generate:key

4. Ejecutar las migraciones en PostgreSQL:
   node ace migration:run

5. Ejecutar los seeders con los datos de prueba:
   node ace db:seed

6. Ejecutar las pruebas unitarias:
   node ace test

7. Iniciar el servidor en modo desarrollo:
   npm run dev

La aplicacion estara disponible en la direccion:
http://localhost:3333

---

## Comandos para Despliegue en Render

En la configuracion del Web Service en Render se deben establecer los siguientes parametros:

- Build Command:
  npm install --include=dev && npm run build

- Start Command:
  node ace migration:run --force && node ace db:seed && node build/bin/server.js
