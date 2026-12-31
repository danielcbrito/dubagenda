import { createFileRoute } from "@tanstack/react-router";
import { lazy } from "react";
import { AuthRedirectGuard, MaintenanceWrapper } from "@/components/AppGuards";
import { RootLayout } from "@/components/RootLayout";
import { SupportChatBubble } from "@/components/support/SupportChatBubble";
const BarbershopUnidades = lazy(() => import("@/pages/BarbershopUnidades"));
export const Route = createFileRoute("/b_/$slug_/unidades")({ head: ({ params }) => ({ links: [{ rel: "canonical", href: "https://dubagenda.lovable.app" + "/b/" + encodeURIComponent(params.slug) + "/unidades" }], meta: [{ property: "og:url", content: "https://dubagenda.lovable.app" + "/b/" + encodeURIComponent(params.slug) + "/unidades" }] }), ssr: false, component: RoutePage });
function RoutePage() { return <AuthRedirectGuard><MaintenanceWrapper><RootLayout><BarbershopUnidades /></RootLayout><SupportChatBubble /></MaintenanceWrapper></AuthRedirectGuard>; }
