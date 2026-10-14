import { Placeholder } from "@/components/Placeholder";
import { useTheme } from "@/theme";

// Not ported yet: stand-in so the gear button on Home works.
export default function Settings() {
  const { t } = useTheme();
  return <Placeholder title={t("settings")} back />;
}
