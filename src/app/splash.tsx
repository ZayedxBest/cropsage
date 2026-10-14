import { Redirect } from "expo-router";

import { HOME } from "@/lib/nav";

// Not ported yet: the splash goes straight to Home for now.
export default function Splash() {
  return <Redirect href={HOME} />;
}
