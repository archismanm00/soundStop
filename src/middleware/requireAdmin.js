export function requireAdmin(req, res, next) {
  const allowed = (process.env.ADMIN_FIREBASE_UIDS || "")
    .split(",")
    .map((uid) => uid.trim())
    .filter(Boolean);

  const uid = req.user?.uid;

  if (!uid || !allowed.includes(uid)) {
    return res.status(403).json({
      success: false,
      message: "Administrator access required.",
    });
  }

  next();
}
