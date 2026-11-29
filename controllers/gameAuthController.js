const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const asyncHandler = require("express-async-handler");
const User = require("../model/userModel");
const GameSession = require("../model/GameSessionModel");
const {
  validatePasswordStrength,
  hashPassword,
} = require("../services/passwordPolicy");

function gameToken(userId) {
  return jwt.sign(
    { id: userId, scope: "game" },
    process.env.JWT_SECRET_NODE,
    { expiresIn: "30d" },
  );
}

function publicUser(user) {
  return {
    _id: user.id,
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    token: gameToken(user._id),
  };
}

const registerGameUser = asyncHandler(async (req, res) => {
  const { firstName, lastName, email, password } = req.body;
  const normalizedEmail = email ? email.toLowerCase().trim() : "";
  const cleanFirstName = (firstName || "").trim();
  const cleanLastName = (lastName || cleanFirstName || "Detective").trim();

  if (!cleanFirstName || !normalizedEmail || !password) {
    res.status(400);
    throw new Error("Nombre, email y password son requeridos.");
  }
  if (!normalizedEmail.includes("@") || !normalizedEmail.includes(".")) {
    res.status(400);
    throw new Error("Email inválido.");
  }

  const passwordError = validatePasswordStrength(password);
  if (passwordError) {
    res.status(400);
    throw new Error(passwordError);
  }

  const existing = await User.findOne({ email: normalizedEmail });
  if (existing) {
    res.status(400);
    throw new Error("Ya existe una cuenta con ese email. Usa Login.");
  }

  const hashedPassword = await hashPassword(password);
  const user = await User.create({
    firstName: cleanFirstName,
    lastName: cleanLastName,
    email: normalizedEmail,
    password: hashedPassword,
    terms: true,
    passwordHistory: [{ hash: hashedPassword, changedAt: new Date() }],
    passwordChangedAt: new Date(),
  });

  res.status(201).json(publicUser(user));
});

const loginGameUser = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const normalizedEmail = email ? email.toLowerCase().trim() : "";
  if (!normalizedEmail || !password) {
    res.status(400);
    throw new Error("Email y password son requeridos.");
  }

  const user = await User.findOne({ email: normalizedEmail });
  if (!user || !user.password) {
    res.status(400);
    throw new Error("Email o password inválido.");
  }

  const isMatch = await bcrypt.compare(password, user.password);
  if (!isMatch) {
    res.status(400);
    throw new Error("Email o password inválido.");
  }

  res.json(publicUser(user));
});

/**
 * Borrado de cuenta desde la app (App Store guideline 5.1.1(v): si dejas crear
 * cuenta, tienes que dejar borrarla desde dentro).
 *
 * Borra el usuario entero y todas sus GameSession, que es donde viven las
 * transcripciones de los interrogatorios: dato personal, no solo progreso.
 * El email queda libre, así que puede volver a registrarse y empezar de cero.
 */
const deleteGameAccount = asyncHandler(async (req, res) => {
  // protectGame trae el usuario con .select() reducido y sin password: hace
  // falta el documento completo para poder comprobar credenciales.
  const user = await User.findById(req.user._id);
  if (!user) {
    res.status(404);
    throw new Error("Usuario no encontrado.");
  }

  // Reconfirmar la contraseña: el token vive 30 días en el dispositivo y esto
  // es irreversible. Las cuentas SSO no tienen password local que comprobar.
  if (user.password) {
    const { password } = req.body || {};
    if (!password) {
      res.status(400);
      throw new Error("Confirma tu contraseña para borrar la cuenta.");
    }
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      // 400 y no 401 a propósito: el token es válido, lo que falla es la
      // confirmación. Con un 401 el cliente interpretaría sesión caducada y
      // echaría al usuario al login por escribir mal su contraseña.
      res.status(400);
      throw new Error("Contraseña incorrecta.");
    }
  }

  const { deletedCount } = await GameSession.deleteMany({ userId: user._id });
  await User.deleteOne({ _id: user._id });

  res.json({
    sessionsDeleted: deletedCount,
    message: "Tu cuenta y todos tus datos han sido eliminados.",
  });
});

module.exports = {
  registerGameUser,
  loginGameUser,
  deleteGameAccount,
};
