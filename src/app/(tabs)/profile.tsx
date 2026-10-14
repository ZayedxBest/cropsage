import { Placeholder } from "@/components/Placeholder";
import { useTheme } from "@/theme";

// Not ported yet: stand-in so the Profile tab works.
export default function Profile() {
  const { t } = useTheme();
  return <Placeholder title={t("navProfile")} tabs />;
}
