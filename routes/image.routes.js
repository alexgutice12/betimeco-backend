const express = require("express");
const { param } = require("express-validator");
const { rateLimit } = require("express-rate-limit");
const validarToken = require("../middlewares/auth.middleware");
const validar = require("../middlewares/validate.middleware");
const { subir, ver } = require("../controllers/image.controller");
const router = express.Router();

const limite = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  keyGenerator: (peticion) => peticion.user._id.toString(),
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { msg: "Has cargado varias fotos. Espera unos minutos para subir otra" },
});

router.post("/", validarToken, limite, (peticion, respuesta, next) => {
  const tipo = (peticion.get("Content-Type") || "").split(";")[0];
  if (!["image/jpeg", "image/png", "image/webp"].includes(tipo)) {
    return respuesta.status(415).json({ msg: "Selecciona una imagen JPG, PNG o WebP" });
  }
  next();
}, express.raw({ type: () => true, limit: "5mb" }), subir);

router.get("/:id", param("id").isMongoId().withMessage("El identificador de la imagen no es válido"), validar, ver);
module.exports = router;
