"use client";

import type { LucideIcon } from "lucide-react";
import { motion } from "framer-motion";
import { BRANDING } from "@/config/branding";
import {
  ShieldCheck,
  FileCheck,
  TrendingDown,
  AlertTriangle,
} from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface ValuePropCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  outcomes: string[];
  index?: number;
}

/**
 * Value Proposition Card Component
 * Showcases business outcomes and compliance benefits
 */
function ValuePropCard({
  icon: Icon,
  title,
  description,
  outcomes,
  index = 0,
}: ValuePropCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ delay: index * 0.1, duration: 0.5 }}
      className="h-full"
    >
      <Card className="surface-interactive border-t-barq-yellow h-full border-t-4">
        <CardHeader>
          <div className="bg-brand-accent/15 text-brand-text mb-3 inline-flex h-12 w-12 items-center justify-center rounded-lg">
            <Icon className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">{title}</CardTitle>
          <CardDescription className="text-base">{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <p className="text-foreground text-sm font-semibold">
              Business Outcomes:
            </p>
            <ul className="space-y-2 text-sm">
              {outcomes.map((outcome, i) => (
                <li key={i} className="flex items-start gap-2">
                  <span className="bg-barq-yellow mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full" />
                  <span className="text-muted-foreground">{outcome}</span>
                </li>
              ))}
            </ul>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

const VALUE_PROPOSITIONS = [
  {
    icon: ShieldCheck,
    title: "Regulatory Compliance",
    description:
      "Audit-ready controls for financial services: verification campaigns, audit exports, and immutable histories.",
    outcomes: [
      "Immutable audit trails across 26+ entity types",
      "Disposal certificates with sanitization evidence",
      "Verification campaigns and compliance-ready exports",
    ],
  },
  {
    icon: FileCheck,
    title: "Lifecycle Automation",
    description:
      "Automate stock, reservations, kits, deployments, and secure disposals with multi-step approvals.",
    outcomes: [
      "Stock → Reservation → Assignment workflows",
      "Asset kits & new-hire bundles with tracking",
      "Secure disposal workflows and certificates",
    ],
  },
  {
    icon: AlertTriangle,
    title: "Operational Resilience",
    description:
      "Map CMDB dependencies, overlay Intune compliance, and run impact analysis on every change.",
    outcomes: [
      "End-to-end service & infrastructure mapping",
      "Change impact analysis using CMDB relationships",
      "Intune compliance + patch tracking dashboards",
    ],
  },
  {
    icon: TrendingDown,
    title: "Financial Governance",
    description:
      "Control hardware, software, and contract spend with live telemetry from assets and services.",
    outcomes: [
      "License allocation vs. entitlement tracking",
      "Contract renewal, depreciation, and warranty alerts",
      "Procurement-to-asset linkage with PO tracking",
    ],
  },
];

/**
 * Value Proposition Section Component
 * Highlights business value for regulated fintech operations
 */
export function ValuePropositionSection() {
  return (
    <div className="space-y-12">
      {/* Section Header */}
      <div className="text-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="mb-4 inline-flex items-center gap-2"
        >
          <Badge
            variant="outline"
            className="border-brand-text/40 bg-brand-accent/10 text-brand-text"
          >
            Enterprise ITAM
          </Badge>
          <Badge
            variant="outline"
            className="border-brand-text/40 bg-brand-accent/10 text-brand-text"
          >
            Compliance Ready
          </Badge>
        </motion.div>
        <motion.h2
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.1, duration: 0.5 }}
          className="mb-4 text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl"
        >
          {BRANDING.valueProps.heading}
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ delay: 0.2, duration: 0.5 }}
          className="text-muted-foreground mx-auto max-w-3xl text-lg"
        >
          {BRANDING.valueProps.subheading}
        </motion.p>
      </div>

      {/* Value Proposition Cards */}
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
        {VALUE_PROPOSITIONS.map((prop, index) => (
          <ValuePropCard key={prop.title} {...prop} index={index} />
        ))}
      </div>

      {/* Statistics Banner */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true }}
        transition={{ delay: 0.4, duration: 0.5 }}
        className="surface-obsidian border-header-border rounded-2xl border p-8"
      >
        <TooltipProvider delayDuration={200}>
          <div className="grid gap-8 text-center md:grid-cols-4 md:divide-x md:divide-white/10">
            {/* Entity Types */}
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="cursor-help transition-transform hover:scale-105">
                  <p className="text-brand-accent mb-2 text-4xl font-bold">
                    26+
                  </p>
                  <p className="text-header-muted text-sm font-medium">
                    Entity Types Tracked
                  </p>
                </div>
              </TooltipTrigger>
              <TooltipContent className="max-w-sm" side="top">
                <div className="space-y-3">
                  <p className="text-brand-text text-sm font-semibold">
                    Entity Breakdown:
                  </p>
                  <div className="space-y-2.5">
                    <div>
                      <p className="text-brand-text/90 text-xs font-medium">
                        Layer 1 (Foundation): 11 entities
                      </p>
                      <p className="text-muted-foreground mt-0.5 ml-3 text-xs leading-relaxed">
                        OrganizationUnit, Person, Role, Location, Vendor,
                        Lifecycle models, Field definitions
                      </p>
                    </div>
                    <div>
                      <p className="text-brand-text/90 text-xs font-medium">
                        Layer 2 (Assets): 9 entities
                      </p>
                      <p className="text-muted-foreground mt-0.5 ml-3 text-xs leading-relaxed">
                        Asset, Category, Model, Assignment, Stock, Movements,
                        Warranty, Maintenance
                      </p>
                    </div>
                    <div>
                      <p className="text-brand-text/90 text-xs font-medium">
                        Layer 3 (Advanced ITAM): 26 entities
                      </p>
                      <p className="text-muted-foreground mt-0.5 ml-3 text-xs leading-relaxed">
                        Disposals (3), Kits (4), Reservations (2), CMDB (6),
                        Contracts (3), Licenses (4), Config (4)
                      </p>
                    </div>
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>

            {/* Use Cases */}
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="cursor-help transition-transform hover:scale-105">
                  <p className="text-brand-accent mb-2 text-4xl font-bold">
                    115+
                  </p>
                  <p className="text-header-muted text-sm font-medium">
                    Use Cases Implemented
                  </p>
                </div>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs" side="top">
                <div className="space-y-3">
                  <p className="text-brand-text text-sm font-semibold">
                    Use Case Breakdown:
                  </p>
                  <div className="space-y-1.5 text-xs">
                    <p>
                      <span className="text-brand-text/90 font-medium">
                        Asset Disposals:
                      </span>{" "}
                      11 use cases
                    </p>
                    <p>
                      <span className="text-brand-text/90 font-medium">
                        Asset Kits:
                      </span>{" "}
                      19 use cases
                    </p>
                    <p>
                      <span className="text-brand-text/90 font-medium">
                        Asset Reservations:
                      </span>{" "}
                      17 use cases
                    </p>
                    <p>
                      <span className="text-brand-text/90 font-medium">
                        CMDB:
                      </span>{" "}
                      28 use cases
                    </p>
                    <p>
                      <span className="text-brand-text/90 font-medium">
                        Contract Management:
                      </span>{" "}
                      17 use cases
                    </p>
                    <p>
                      <span className="text-brand-text/90 font-medium">
                        License Management:
                      </span>{" "}
                      23 use cases
                    </p>
                    <p className="text-muted-foreground mt-2.5 italic">
                      Plus foundation and asset management use cases
                    </p>
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>

            {/* Audit Trail */}
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="cursor-help transition-transform hover:scale-105">
                  <p className="text-brand-accent mb-2 text-4xl font-bold">
                    100%
                  </p>
                  <p className="text-header-muted text-sm font-medium">
                    Audit Trail Coverage
                  </p>
                </div>
              </TooltipTrigger>
              <TooltipContent className="max-w-sm" side="top">
                <div className="space-y-3">
                  <p className="text-brand-text text-sm font-semibold">
                    What's Tracked:
                  </p>
                  <div className="space-y-2">
                    <p className="text-brand-text/90 text-xs font-medium">
                      All entity changes logged with:
                    </p>
                    <div className="text-muted-foreground ml-3 space-y-1 text-xs">
                      <p>
                        • <span className="text-foreground/80">Who</span> made
                        the change (user ID)
                      </p>
                      <p>
                        • <span className="text-foreground/80">What</span> was
                        changed (entity type & ID)
                      </p>
                      <p>
                        • <span className="text-foreground/80">When</span> it
                        happened (timestamp)
                      </p>
                      <p>
                        • <span className="text-foreground/80">Why</span> it
                        changed (action & reason)
                      </p>
                    </div>
                    <p className="text-muted-foreground mt-2.5 text-xs leading-relaxed italic">
                      Covers Assets, CIs, Disposals, Kits, Reservations,
                      Contracts, Licenses, and all 26+ entities
                    </p>
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>

            {/* Compliance */}
            <Tooltip>
              <TooltipTrigger asChild>
                <div className="cursor-help transition-transform hover:scale-105">
                  <p className="text-brand-accent mb-2 text-4xl font-bold">
                    24/7
                  </p>
                  <p className="text-header-muted text-sm font-medium">
                    Compliance Ready
                  </p>
                </div>
              </TooltipTrigger>
              <TooltipContent className="max-w-xs" side="top">
                <div className="space-y-3">
                  <p className="text-brand-text text-sm font-semibold">
                    Compliance Requirements Met:
                  </p>
                  <div className="space-y-2.5 text-xs">
                    <div>
                      <p className="text-brand-text/90 font-medium">
                        Documentation & Audit:
                      </p>
                      <div className="text-muted-foreground mt-1 ml-3 space-y-0.5">
                        <p>• Immutable audit trails</p>
                        <p>• Exportable compliance reports</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-brand-text/90 font-medium">
                        Data Security:
                      </p>
                      <div className="text-muted-foreground mt-1 ml-3 space-y-0.5">
                        <p>• Disposal sanitization tracking</p>
                        <p>• Disposal certificates</p>
                      </div>
                    </div>
                    <div>
                      <p className="text-brand-text/90 font-medium">
                        Access Control:
                      </p>
                      <div className="text-muted-foreground mt-1 ml-3 space-y-0.5">
                        <p>• Role-based permissions</p>
                        <p>• Temporal role assignments</p>
                      </div>
                    </div>
                  </div>
                </div>
              </TooltipContent>
            </Tooltip>
          </div>
        </TooltipProvider>
      </motion.div>
    </div>
  );
}
