import {
  Blocks,
  ClipboardList,
  Code2,
  Contact,
  Gamepad2,
  ListTodo,
  PanelTop,
  ShieldCheck,
  Timer,
  WalletCards,
  type LucideIcon,
} from "lucide-react";
import type { Agent, Template } from "@/lib/data";

type IconName = Agent["icon"] | Template["icon"];

const icons: Record<IconName, LucideIcon> = {
  Blocks,
  ClipboardList,
  Code2,
  Contact,
  Gamepad2,
  ListTodo,
  PanelTop,
  ShieldCheck,
  Timer,
  WalletCards,
};

export function DataIcon({
  name,
  className,
}: {
  name: IconName;
  className?: string;
}) {
  const Icon = icons[name];

  return <Icon aria-hidden="true" className={className} />;
}
