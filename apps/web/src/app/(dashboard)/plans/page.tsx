import type { Metadata } from "next";
import { PlansContent } from "@/components/plans/plans-content";
import { messages } from "@/lib/messages";

export const metadata: Metadata = {
  title: messages.plans,
};

export default function PlansPage() {
  return <PlansContent />;
}
