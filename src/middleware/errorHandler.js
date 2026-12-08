export function notFoundHandler(req, res) {
    res.status(404).json({
        success: false,
        message: `Route not found: ${req.method} ${req.originalUrl}`,
    });
}

export function errorHandler(err, req, res, next) {
    console.error(err.stack || err);

    if (res.headersSent) {
        return next(err);
    }

    const status = Number(err.status || err.statusCode) || 500;

    res.status(status >= 400 && status < 600 ? status : 500).json({
        success: false,
        message:
            status >= 500
                ? "Internal server error"
                : err.message || "Request failed",
    });
}
