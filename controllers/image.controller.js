const sharp = require("sharp");
const Imagen = require("../models/Imagen");

const formatos = { "image/jpeg": "jpeg", "image/png": "png", "image/webp": "webp" };

const subir = async (peticion, respuesta, next) => {
  if (!Buffer.isBuffer(peticion.body) || !peticion.body.length) {
    return respuesta.status(400).json({ msg: "Selecciona una fotografía" });
  }
  let contenido;
  try {
    const foto = sharp(peticion.body, { limitInputPixels: 25000000 });
    const datos = await foto.metadata();
    if (datos.format !== formatos[peticion.get("Content-Type").split(";")[0]]) {
      return respuesta.status(415).json({ msg: "El archivo debe ser una imagen JPG, PNG o WebP válida" });
    }
    contenido = await foto.rotate()
      .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 }).toBuffer();
  } catch {
    return respuesta.status(400).json({ msg: "No pudimos leer esa imagen. Usa una foto JPG, PNG o WebP de hasta 25 megapíxeles" });
  }
  if (contenido.length > 2 * 1024 * 1024) {
    return respuesta.status(413).json({ msg: "La imagen sigue siendo demasiado grande. Selecciona una foto más pequeña" });
  }
  try {
    const imagen = await Imagen.create({ contenido, usuario: peticion.user._id });
    respuesta.status(201).json({ imagen: "/api/imagenes/" + imagen._id.toString() });
  } catch (error) {
    next(error);
  }
};

const ver = async (peticion, respuesta, next) => {
  try {
    const imagen = await Imagen.findById(peticion.params.id).select("+contenido");
    if (!imagen) return respuesta.status(404).json({ msg: "La imagen no existe" });
    respuesta.set({
      "Content-Type": "image/webp",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "public, max-age=86400, immutable",
    }).send(Buffer.from(imagen.contenido));
  } catch (error) {
    next(error);
  }
};

module.exports = { subir, ver };
