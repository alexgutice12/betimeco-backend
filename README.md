# Backend de BeTimeCo

API de la colección de relojes de BeTimeCo, con registro, login y gestión de productos. Usa Node.js, Express, Mongoose, JWT, bcrypt y express-validator.

## Ejecutarlo

En una terminal, dentro de esta carpeta:

```powershell
npm.cmd install
npm.cmd run dev
```

Copia `.env.example` a `.env` y completa `MONGO_URI` y `SECRET_KEY`. Si ya existe un `.env` configurado, conserva sus valores. `SECRET_KEY` debe tener al menos 32 caracteres aleatorios. `FRONTEND_ORIGIN` contiene el origen de Angular, por defecto http://localhost:4200.

El servidor espera a que Atlas responda antes de escuchar en el puerto 3000. GET http://localhost:3000/api/estado muestra la conexión. No publiques .env ni credenciales.

## Organización

- index.js carga la configuración, conecta MongoDB e inicia el servidor.
- app.js configura Express, CORS, las rutas y los errores.
- config/db.js conecta con Atlas.
- models/ contiene los modelos de usuarios, productos, mensajes y fotografías.
- routes/ asocia direcciones con validadores, middleware y controladores.
- validators/ comprueba los datos de entrada.
- middlewares/ valida el formulario y verifica el JWT.
- controllers/ ejecuta el registro, login y CRUD.

La configuración de Express en `app.js` permite probar la API sin iniciar el servidor definido en `index.js`.

## Endpoints

| Método | Dirección | Uso | Sesión |
| --- | --- | --- | --- |
| GET | /api/estado | Estado de conexión | No |
| POST | /api/auth/registrar | Nombre, email y password | No |
| POST | /api/auth/login | Email y password; devuelve token y usuario | No |
| POST | /api/contacto | Guardar nombre, correo y mensaje de contacto | No |
| POST | /api/imagenes | Subir una fotografía JPG, PNG o WebP (máximo 5 MB) | Sí |
| GET | /api/imagenes/:id | Consultar una fotografía del catálogo | No |
| GET | /api/auth/perfil | Datos de la cuenta actual | Sí |
| GET | /api/product | Catálogo, hasta 200 productos | No |
| GET | /api/product/:id | Detalle de un producto | No |
| GET | /api/product/mis-productos | Productos de la cuenta actual | Sí |
| POST | /api/product | Crear un producto | Sí |
| PUT | /api/product/:id | Editar todos sus datos | Sí, propietario |
| DELETE | /api/product/:id | Eliminar un producto | Sí, propietario |

Para las rutas protegidas usa Authorization: Bearer TOKEN. El token dura una hora. El propietario se obtiene del JWT y se comprueba en la base; no se acepta desde el formulario.

El catálogo es público. Cada cuenta administra únicamente los productos que creó: es el alcance de esta versión académica, no un sistema con roles de administración de una tienda en producción.

Los productos tienen nombre, descripción, precio en COP, stock entero, categoría e imagen. Las categorías son Deportivo, Clásico, Urbano y Elegante. Se permite seleccionar las imágenes de /img, una foto subida por la cuenta o una URL HTTPS.

## Fotografías de productos

`POST /api/imagenes` recibe el archivo binario con su `Content-Type` (`image/jpeg`, `image/png` o `image/webp`) y el token en `Authorization: Bearer TOKEN`. Comprueba el contenido, permite hasta 25 megapíxeles y genera una imagen WebP de máximo 1200 píxeles por lado. La fotografía se guarda en la colección `imagenes` de MongoDB. La respuesta incluye una ruta relativa que se usa en el campo `imagen` del producto.

Solo se pueden asignar rutas de fotografías subidas por la misma cuenta. La consulta de la foto es pública porque se muestra en el catálogo. Se permiten hasta 20 cargas por cuenta cada 15 minutos. Las fotografías permanecen guardadas al borrar un producto; no hay una limpieza automática de fotos sin uso.

En Postman, utiliza `Body → binary` para cargar un archivo. El frontend resuelve estas rutas con la dirección actual de la API, sin guardar la IP del servidor dentro del producto.

## Respuestas y validaciones

- 200: consulta, login, edición o eliminación completada.
- 201: cuenta, producto, fotografía o mensaje guardado.
- 400: datos, identificador o JSON inválidos; errors incluye campo y mensaje, sin contraseñas.
- 401: credenciales incorrectas o token ausente, inválido o vencido.
- 404: ruta o producto inexistente; también cuando se intenta modificar un producto ajeno, para no revelar su propietario.
- 409: correo ya registrado.
- 413: petición demasiado grande.
- 415: formato de imagen no admitido o diferente al contenido del archivo.
- 429: demasiados intentos de registro, login, contacto o carga de fotografías.
- 500: fallo interno inesperado, sin mostrar detalles privados.
- 503: la conexión a MongoDB no está disponible en la consulta de estado.

El código 502 corresponde a errores de una pasarela o proxy y no forma parte de las validaciones de esta API.

## Pruebas

```powershell
npm.cmd test
```

Las pruebas crean una base temporal de nombre betimeco_pruebas_..., comprueban autenticación, CRUD, mensajes de contacto, fotografías, bcrypt y aislamiento entre cuentas y eliminan exclusivamente esa base al terminar. No usan los documentos de betimeco. Incluyen fallos simulados para verificar la respuesta 500 y comprueban el formato, tamaño, consulta y propietario de las fotografías.

## Mensajes de contacto

El formulario guarda los mensajes en `betimeco → mensajes`, con nombre, correo, mensaje y fechas. La respuesta 201 confirma que MongoDB guardó el mensaje. Los datos se validan con express-validator y se permiten hasta 10 intentos por IP cada 15 minutos. No existe una ruta pública para leer los mensajes; se consultan desde Atlas. No se envían notificaciones por correo.

Importa postman/BeTimeCo.postman_collection.json en Postman y ejecuta las peticiones en orden. El login guarda token y la creación de producto guarda productId automáticamente. La colección usa datos ficticios para practicar; no contiene las credenciales de Atlas.

## Datos de demostración

```powershell
npm.cmd run demo
```

Crea una cuenta de demostración y seis relojes sólo si aún no existen. No cambia contraseñas de cuentas existentes. Su correo y contraseña se guardan localmente como DEMO_EMAIL y DEMO_PASSWORD en .env. No publiques ese archivo ni lo muestres en el vídeo. El carrito del frontend guarda una selección; no cobra, crea pedidos ni reserva stock.

## Configuración opcional de DNS

`DNS_SERVERS` permite indicar servidores DNS para resolver los registros SRV de Atlas. Esta opción afecta únicamente al proceso Node.

## Créditos

Desarrollo con asistencia de Codex.
