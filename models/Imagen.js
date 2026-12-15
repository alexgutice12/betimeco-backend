const mongoose = require("mongoose");

const imagenSchema = new mongoose.Schema({
  contenido: { type: Buffer, required: true, select: false },
  usuario: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  createdAt: { type: Date, default: Date.now },
}, { collection: "imagenes" });

module.exports = mongoose.model("Imagen", imagenSchema);
