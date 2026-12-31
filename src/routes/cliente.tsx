import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const Cliente = lazy(() => import("@/pages/Cliente"));
export const Route = createFileRoute("/cliente")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><Cliente /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
