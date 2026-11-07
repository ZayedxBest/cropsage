// Deploys the API routes to EAS Hosting: npm run deploy:api
// Extra flags go to `eas deploy`, for example: npm run deploy:api -- --alias test
//
// EXPO_NO_DOTENV stops `eas deploy` from merging the local .env into the deployment, so production
// gets only the variables stored in the EAS environment, never a laptop's test settings.
//
// `eas deploy --prod` did not reliably move the production URL to the new deployment, so the
// deployment is created first and then promoted explicitly by its id.
import { execSync } from "node:child_process";

const env = { ...process.env, EXPO_NO_DOTENV: "1" };
const extra = process.argv.slice(2);
const environment = process.env.DEPLOY_ENV || "production";
const eas = "npx eas-cli@latest";

execSync("npx expo export --platform web --no-ssg", { stdio: "inherit", env });
const out = execSync(`${eas} deploy --environment ${environment} --non-interactive --dev-domain cropsage --json ${extra.join(" ")}`, {
  env,
  stdio: ["inherit", "pipe", "inherit"],
}).toString();
const { identifier, url } = JSON.parse(out);
console.log(`Deployed ${url}`);

if (!extra.includes("--alias")) {
  execSync(`${eas} deploy:alias --prod --id ${identifier} --non-interactive`, { stdio: "inherit", env });
  console.log("Promoted to https://cropsage.expo.app");
}
