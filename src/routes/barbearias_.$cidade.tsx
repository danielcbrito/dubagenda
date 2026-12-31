import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const BarbershopsCityGuide = lazy(() => import("@/pages/BarbershopsCityGuide"));
export const Route = createFileRoute("/barbearias_/$cidade")({ ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><BarbershopsCityGuide /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
