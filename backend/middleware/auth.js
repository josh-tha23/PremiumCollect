const jwt = require("jsonwebtoken");
function verifyToken(req, res, next) {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            message: "Access denied. Please log in."
        });
    }
    const token = authHeader.split(" ")[1];
    try {
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );
        req.user = decoded;
        next();
    } catch (error) {
        console.log("JWT Verification Error:", error.name);
        return res.status(401).json({
            message: "Invalid or expired token."
        });
    }
}
function authorizeRoles(...allowedRoles) {
    return (req, res, next) => {
        if (!allowedRoles.includes(req.user.role)) {
            return res.status(403).json({
                message: "You do not have permission."
            });
        }
        next();
    };
}
module.exports = {
    verifyToken,
    authorizeRoles
};
