import "dotenv/config";
import { validateEnv } from "./config/env.js";

validateEnv();

console.log("SoundStop environment configuration validated");

const { default: app } = await import("./app.js");

const PORT = Number(process.env.PORT || 5000);

app.listen(PORT, "0.0.0.0", () => {
    console.log(`SoundStop API running on port ${PORT}`);
});
