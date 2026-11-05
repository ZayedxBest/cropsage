// Deploys the API routes to EAS Hosting: npm run deploy:api
// Extra flags go to `eas deploy`, for example: npm run deploy:api -- --alias test
//
// EXPO_NO_DOTENV stops `eas deploy` from merging the local .env into the deployment, so production
// gets only the variables stored in the EAS environment, never a laptop's test settings.
import { execSync } from "node:child_process";

const env = { ...process.env, EXPO_NO_DOTENV: "1" };
const extra = process.argv.slice(2);
const environment = process.env.DEPLOY_ENV || "production";
const target = extra.includes("--alias") ? [] : ["--prod"];
const run = (command) => execSync(command, { stdio: "inherit", env });

run("npx expo export --platform web --no-ssg");
run(["npx eas-cli@latest deploy", ...target, `--environment ${environment}`, "--non-interactive --dev-domain cropsage", ...extra].join(" "));
