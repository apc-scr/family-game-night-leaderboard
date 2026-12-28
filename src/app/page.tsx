import { GameNightApp } from "@/components/GameNightApp";
import { PasswordScreen } from "@/components/PasswordScreen";
import { isUnlocked } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  if (!(await isUnlocked())) {
    return <PasswordScreen />;
  }
  return <GameNightApp />;
}
