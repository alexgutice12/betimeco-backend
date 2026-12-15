require("dotenv").config({ quiet: true });
const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

// Las pruebas crean una base temporal propia; nunca usan la base betimeco.
const baseTemporal =
  "betimeco_pruebas_" + Date.now() + "_" + randomBytes(3).toString("hex");
const uri = new URL(process.env.MONGO_URI);
uri.pathname = "/" + baseTemporal;
process.env.MONGO_URI = uri.toString();
const app = require("../app");
const conectar = require("../config/db");
const User = require("../models/User");
const Product = require("../models/Product");
const Mensaje = require("../models/Mensaje");
const Imagen = require("../models/Imagen");
const sharp = require("sharp");

const ejecutar = async () => {
  let servidor;
  let comprobaciones = 0;
  const estado = (resultado, esperado) => {
    assert.equal(resultado.status, esperado);
    comprobaciones++;
  };
  try {
    await conectar();
    await User.init();
    servidor = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => servidor.once("listening", resolve));
    const url = "http://127.0.0.1:" + servidor.address().port + "/api";
    const pedir = async (ruta, metodo = "GET", cuerpo, token) => {
      const respuesta = await fetch(url + ruta, {
        method: metodo,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        ...(cuerpo === undefined ? {} : { body: JSON.stringify(cuerpo) }),
      });
      return { status: respuesta.status, data: await respuesta.json() };
    };
    estado(await pedir("/estado"), 200);
    const contacto = {
      nombre: "  Consulta de prueba  ",
      correo: "  CONTACTO@example.com  ",
      mensaje: "  Quiero consultar la disponibilidad del reloj Hexa Black.  ",
    };
    estado(await pedir("/contacto", "POST", { nombre: " ", correo: "mal", mensaje: "corto" }), 400);
    assert.equal(await Mensaje.countDocuments(), 0);
    const recibido = await pedir("/contacto", "POST", { ...contacto, campoAjeno: "no guardar" });
    estado(recibido, 201);
    assert.equal(recibido.data.correo, undefined);
    const mensajeGuardado = await Mensaje.findOne({ correo: "contacto@example.com" }).lean();
    assert.equal(mensajeGuardado.nombre, contacto.nombre.trim());
    assert.equal(mensajeGuardado.mensaje, contacto.mensaje.trim());
    assert.equal(mensajeGuardado.campoAjeno, undefined);
    estado(await pedir("/contacto"), 404);
    estado(await pedir("/contacto", "POST", { ...contacto, mensaje: "x".repeat(2001) }), 400);
    estado(await pedir("/contacto", "POST", { ...contacto, nombre: { $ne: null } }), 400);
    const crearMensaje = Mensaje.create;
    Mensaje.create = () => { throw new Error("Fallo simulado al guardar un mensaje"); };
    try {
      const fallo = await pedir("/contacto", "POST", contacto);
      estado(fallo, 500);
      assert.equal(fallo.data.msg.includes("simulado"), false);
    } finally {
      Mensaje.create = crearMensaje;
    }
    assert.equal(await Mensaje.countDocuments(), 1);
    for (let intento = 0; intento < 5; intento++) {
      await pedir("/contacto", "POST", { nombre: "", correo: "", mensaje: "" });
    }
    estado(await pedir("/contacto", "POST", contacto), 429);
    assert.equal(await Mensaje.countDocuments(), 1);
    estado(
      await pedir("/auth/registrar", "POST", {
        nombre: "a",
        email: "incorrecto",
        password: "123",
      }),
      400,
    );
    const cuenta = {
      nombre: "Cuenta de prueba",
      email: "prueba@example.com",
      password: "ClaveTemporal!29",
    };
    const registro = await pedir("/auth/registrar", "POST", cuenta);
    estado(registro, 201);
    assert.equal(registro.data.usuario.password, undefined);
    const guardado = await User.findOne({ email: cuenta.email }).select(
      "+password",
    );
    assert.notEqual(guardado.password, cuenta.password);
    estado(await pedir("/auth/registrar", "POST", cuenta), 409);
    estado(
      await pedir("/auth/login", "POST", {
        email: cuenta.email,
        password: "incorrecta",
      }),
      401,
    );
    const acceso = await pedir("/auth/login", "POST", cuenta);
    estado(acceso, 200);
    const token = acceso.data.token;
    const fotoPNG = await sharp({ create: { width: 1600, height: 800, channels: 3, background: "#255946" } }).png().toBuffer();
    const subirFoto = async (contenido, tipo = "image/png", tokenFoto = token) => {
      const r = await fetch(url + "/imagenes", {
        method: "POST",
        headers: { "Content-Type": tipo, ...(tokenFoto ? { Authorization: "Bearer " + tokenFoto } : {}) },
        body: contenido,
      });
      return { status: r.status, data: await r.json() };
    };
    estado(await subirFoto(fotoPNG, "image/png", null), 401);
    estado(await subirFoto(Buffer.from("<svg></svg>"), "image/svg+xml"), 415);
    estado(await subirFoto(Buffer.from("Esto no es una imagen")), 400);
    estado(await subirFoto(fotoPNG, "image/jpeg"), 415);
    estado(await subirFoto(Buffer.alloc(5 * 1024 * 1024 + 1)), 413);
    const fotoSubida = await subirFoto(fotoPNG);
    estado(fotoSubida, 201);
    assert.match(fotoSubida.data.imagen, /^\/api\/imagenes\/[a-f\d]{24}$/);
    assert.deepEqual(Object.keys(fotoSubida.data), ["imagen"]);
    const fotoPublica = await fetch(url.replace(/\/api$/, "") + fotoSubida.data.imagen);
    estado(fotoPublica, 200);
    assert.equal(fotoPublica.headers.get("content-type"), "image/webp");
    assert.equal(fotoPublica.headers.get("x-content-type-options"), "nosniff");
    const fotoProcesada = await sharp(Buffer.from(await fotoPublica.arrayBuffer())).metadata();
    assert.equal(fotoProcesada.width, 1200);
    assert.equal(fotoProcesada.height, 600);
    assert.equal((await Imagen.findOne().lean()).usuario.toString(), registro.data.usuario.id);
    estado(await pedir("/imagenes/no-es-id"), 400);
    estado(await pedir("/imagenes/000000000000000000000000"), 404);
    estado(await pedir("/auth/perfil"), 401);
    estado(await pedir("/auth/perfil", "GET", undefined, "invalido"), 401);
    const vencido = jwt.sign(
      { id: registro.data.usuario.id },
      process.env.SECRET_KEY,
      { expiresIn: -1 },
    );
    estado(await pedir("/auth/perfil", "GET", undefined, vencido), 401);
    estado(await pedir("/auth/perfil", "GET", undefined, token), 200);
    const producto = {
      nombre: "Hexa de prueba",
      descripcion: "Reloj creado únicamente durante las pruebas.",
      precio: 189900,
      stock: 4,
      categoria: "Deportivo",
      imagen: fotoSubida.data.imagen,
    };
    estado(await pedir("/product", "POST", producto), 401);
    estado(
      await pedir("/product", "POST", { ...producto, precio: -10 }, token),
      400,
    );
    const creado = await pedir(
      "/product",
      "POST",
      { ...producto, usuario: "000000000000000000000000" },
      token,
    );
    estado(creado, 201);
    assert.equal(creado.data.imagen, fotoSubida.data.imagen);
    assert.equal(creado.data.usuario, registro.data.usuario.id);
    const id = creado.data._id;
    estado(await pedir("/product"), 200);
    estado(await pedir("/product/mis-productos", "GET", undefined, token), 200);
    estado(await pedir("/product/" + id), 200);
    estado(await pedir("/product/no-es-un-id"), 400);
    estado(await pedir("/product/000000000000000000000000"), 404);
    await pedir("/auth/registrar", "POST", {
      ...cuenta,
      email: "otra@example.com",
    });
    const otra = await pedir("/auth/login", "POST", {
      ...cuenta,
      email: "otra@example.com",
    });
    estado(await pedir("/product", "POST", producto, otra.data.token), 400);
    estado(
      await pedir("/product/" + id, "PUT", { ...producto, imagen: "/img/reloj-hexa-negro.jpg" }, otra.data.token),
      404,
    );
    estado(
      await pedir("/product/" + id, "DELETE", undefined, otra.data.token),
      404,
    );
    const editado = await pedir(
      "/product/" + id,
      "PUT",
      { ...producto, precio: 199900, stock: 2 },
      token,
    );
    estado(editado, 200);
    assert.equal(editado.data.precio, 199900);
    assert.equal(editado.data.stock, 2);
    assert.equal(editado.data.imagen, fotoSubida.data.imagen);
    const buscarOriginal = Product.find;
    Product.find = () => {
      throw new Error("Fallo simulado de base de datos");
    };
    try {
      estado(await pedir("/product"), 500);
    } finally {
      Product.find = buscarOriginal;
    }
    estado(await pedir("/product/" + id, "DELETE", undefined, token), 200);
    estado(await pedir("/product/" + id), 404);
    estado(await pedir("/no-existe"), 404);
    console.log(
      "Pruebas correctas: " +
        comprobaciones +
        " comprobaciones HTTP, contraseña protegida y aislamiento entre cuentas.",
    );
  } finally {
    if (servidor) await new Promise((resolve) => servidor.close(resolve));
    if (mongoose.connection.readyState === 1) {
      assert.equal(mongoose.connection.name, baseTemporal);
      await mongoose.connection.db.dropDatabase();
    }
    await mongoose.disconnect();
  }
};
module.exports = ejecutar().catch((error) => {
  console.error(
    "Prueba fallida:",
    error.name,
    error instanceof assert.AssertionError
      ? error.message
      : "Revisa la conexión o el servidor",
  );
  process.exitCode = 1;
});
