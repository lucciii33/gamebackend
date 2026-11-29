const express = require("express");
const router = express.Router();
const {
  registerGameUser,
  loginGameUser,
  deleteGameAccount,
} = require("../controllers/gameAuthController");
const { protectGame } = require("../middleware/gameAuthMiddleware");
const { authLimiter } = require("../middleware/rateLimiters");

router.post("/register", authLimiter, registerGameUser);
router.post("/login", authLimiter, loginGameUser);
// Borrado de cuenta. Lleva authLimiter porque reconfirma la contraseña: sin él
// sería un oráculo cómodo para probar credenciales a fuerza bruta.
router.delete("/me", authLimiter, protectGame, deleteGameAccount);

module.exports = router;
