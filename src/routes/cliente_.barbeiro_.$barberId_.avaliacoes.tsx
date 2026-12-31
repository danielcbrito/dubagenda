import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const BarberReviews = lazy(() => import("@/pages/BarberReviews"));
export const Route = createFileRoute("/cliente_/barbeiro_/$barberId_/avaliacoes")({ ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><BarberReviews /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
