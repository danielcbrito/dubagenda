import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const NotFound = lazy(() => import("@/pages/NotFound"));
export const Route = createFileRoute("/$")({ ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><NotFound /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
