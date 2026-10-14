import { Placeholder } from "@/components/Placeholder";
import { useTheme } from "@/theme";

// Not ported yet: stand-in so the "My checks" tab works.
export default function History() {
  const { t } = useTheme();
  return <Placeholder title={t("myChecks")} tabs />;
}
