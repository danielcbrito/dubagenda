import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const BarbershopPublic = lazy(() => import("@/pages/BarbershopPublic"));
export const Route = createFileRoute("/b_/$slug")({ ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><BarbershopPublic /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
