import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const ClientePixCheckout = lazy(() => import("@/pages/ClientePixCheckout"));
export const Route = createFileRoute("/cliente_/pix-checkout")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/cliente/pix-checkout" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/cliente/pix-checkout" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><ClientePixCheckout /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
