import { rateLimit } from "express-rate-limit";

export const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    skip: (req) =>
        req.path === "/checkout/webhook" ||
        req.path.startsWith("/checkout/webhook/"),
    handler: (_req, res) => {
        res.status(429).json({
            success: false,
            message: "Too many API requests. Please try again later.",
        });
    },
});

export const checkoutLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    handler: (_req, res) => {
        res.status(429).json({
            success: false,
            message: "Too many checkout requests. Please try again shortly.",
        });
    },
});
