import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const Flowchart = lazy(() => import("@/pages/Flowchart"));
export const Route = createFileRoute("/flowchart")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/flowchart" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/flowchart" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><Flowchart /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
