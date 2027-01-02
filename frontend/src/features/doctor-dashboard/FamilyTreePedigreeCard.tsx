"use client";

import React, { useEffect, useState } from "react";
import {
  Users,
  ShieldAlert,
  AlertTriangle,
  Dna,
  RefreshCw,
  UserCheck,
  HeartPulse,
  GitBranch,
} from "lucide-react";
import { apiRequest } from "@/lib/api";

interface ParentNode {
  name: string;
  nic?: string | null;
  is_registered_patient?: boolean;
  user_id?: number | null;
}

interface SiblingNode {
  patient_id: number;
  username?: string;
  full_name: string;
  birthday?: string | null;
  household_exposures?: Array<{ relative?: string; disease?: string; diagnosed_date?: string }>;
}

interface FamilyAllergy {
  relative?: string;
  allergen?: string;
  severity?: string;
}

interface HouseholdExposure {
  relative?: string;
  disease?: string;
  diagnosed_date?: string;
}

interface FamilyTreePayload {
  family_unit_id: string;
  patient: {
    id: number;
    name: string;
    birthday?: string | null;
    phone?: string | null;
    nic?: string | null;
  };
  parents: {
    father: ParentNode;
    mother: ParentNode;
  };
  siblings: SiblingNode[];
  siblings_count: number;
  hereditary_risks: string[];
  family_allergies: Array<FamilyAllergy | string>;
  household_exposures: Array<HouseholdExposure | string>;
  pedigree_summary?: {
    total_family_members: number;
    high_risk_flags: string[];
    active_household_infection_alert: boolean;
  };
}

interface Props {
  patientId: number | string | null | undefined;
  patientName?: string;
}

function parseNumericPatientId(raw: number | string | null | undefined): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw > 0) return raw;
  if (typeof raw === "string") {
    const digits = raw.replace(/\D+/g, "");
    const n = Number(digits);
    if (Number.isFinite(n) && n > 0) return n;
  }
  return null;
}

export default function FamilyTreePedigreeCard({ patientId, patientName }: Props) {
  const numericId = parseNumericPatientId(patientId);
  const [tree, setTree] = useState<FamilyTreePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedNode, setSelectedNode] = useState<{
    role: string;
    name: string;
    detail: string;
  } | null>(null);

  const loadTree = async (id: number) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest(`/api/patient/family-tree/${id}/`);
      if (res?.family_tree) {
        setTree(res.family_tree);
      } else {
        setTree(null);
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load family tree.");
      setTree(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setSelectedNode(null);
    if (numericId) {
      void loadTree(numericId);
    } else {
      setTree(null);
    }
  }, [numericId]);

  const childrenNodes = tree
    ? [
        {
          key: `patient-${tree.patient.id}`,
          name: tree.patient.name || patientName || "Current Patient",
          role: "Current Patient",
          isCurrent: true,
          hasExposure: (tree.household_exposures || []).length > 0,
          detail: tree.patient.nic ? `NIC: ${tree.patient.nic}` : "Index Patient",
        },
        ...(tree.siblings || []).map((sib) => ({
          key: `sib-${sib.patient_id}`,
          name: sib.full_name || sib.username || "Sibling",
          role: "Linked Sibling",
          isCurrent: false,
          hasExposure: Array.isArray(sib.household_exposures) && sib.household_exposures.length > 0,
          detail: sib.birthday ? `DOB: ${sib.birthday}` : "Same Family Unit ID",
        })),
      ]
    : [];

  // SVG Layout geometry
  const svgWidth = Math.max(540, childrenNodes.length * 165);
  const svgHeight = 250;
  const centerX = svgWidth / 2;
  const fatherX = centerX - 135;
  const motherX = centerX + 135;
  const parentY = 48;
  const midY = 122;
  const childY = 186;

  const childPositions = childrenNodes.map((_, idx) => {
    if (childrenNodes.length === 1) return centerX;
    const span = Math.min(svgWidth - 150, (childrenNodes.length - 1) * 165);
    const startX = centerX - span / 2;
    return startX + (span * idx) / (childrenNodes.length - 1);
  });

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-5 py-3.5 bg-gradient-to-r from-indigo-50 via-sky-50 to-teal-50 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shadow-sm">
            <GitBranch className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Clinical Family Tree &amp; Hereditary Background
              </h3>
              {tree?.family_unit_id && (
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-700 border border-indigo-200">
                  {tree.family_unit_id}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500">
              Interactive pedigree graph synced from patient profile &amp; household exposure records
            </p>
          </div>
        </div>

        {numericId && (
          <button
            type="button"
            onClick={() => void loadTree(numericId)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>{loading ? "Syncing..." : "Refresh Tree"}</span>
          </button>
        )}
      </div>

      {/* Body */}
      <div className="p-5 space-y-4">
        {loading && !tree ? (
          <div className="py-10 text-center text-xs text-slate-500">
            Loading patient family pedigree graph...
          </div>
        ) : error ? (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        ) : !tree ? (
          <div className="py-8 px-4 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-1.5">
            <Users className="w-7 h-7 text-slate-400 mx-auto" />
            <p className="text-xs font-semibold text-slate-700">
              No Family Tree Recorded Yet
            </p>
            <p className="text-[11px] text-slate-500 max-w-md mx-auto">
              Once {patientName || "this patient"} adds their Mother, Father, and hereditary risks in the MediTrack Mobile App, the interactive pedigree graph will appear here automatically.
            </p>
          </div>
        ) : (
          <>
            {/* Interactive SVG Family Pedigree Diagram */}
            <div className="w-full overflow-x-auto rounded-xl bg-slate-50/90 border border-slate-200/80 p-3">
              <svg
                viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                className="w-full min-w-[500px] h-[240px]"
                role="img"
                aria-label="Patient Clinical Family Tree Pedigree"
              >
                {/* Union line between Father and Mother */}
                <line
                  x1={fatherX + 68}
                  y1={parentY}
                  x2={motherX - 68}
                  y2={parentY}
                  stroke="#6366F1"
                  strokeWidth="2.5"
                  strokeDasharray="4 3"
                />
                {/* Union heart/node dot */}
                <circle cx={centerX} cy={parentY} r="5" fill="#6366F1" />

                {/* Vertical trunk from parents union down to sibling rail */}
                <line
                  x1={centerX}
                  y1={parentY + 5}
                  x2={centerX}
                  y2={midY}
                  stroke="#64748B"
                  strokeWidth="2"
                />

                {/* Horizontal sibling rail if multiple children */}
                {childPositions.length > 1 && (
                  <line
                    x1={childPositions[0]}
                    y1={midY}
                    x2={childPositions[childPositions.length - 1]}
                    y2={midY}
                    stroke="#64748B"
                    strokeWidth="2"
                  />
                )}

                {/* Vertical drop lines to each child */}
                {childPositions.map((cx, i) => (
                  <line
                    key={`drop-${i}`}
                    x1={cx}
                    y1={midY}
                    x2={cx}
                    y2={childY - 30}
                    stroke={childrenNodes[i].isCurrent ? "#0EA5E9" : "#64748B"}
                    strokeWidth={childrenNodes[i].isCurrent ? "2.5" : "2"}
                  />
                ))}

                {/* Father Node (Pedigree Square) */}
                <g
                  transform={`translate(${fatherX - 68}, ${parentY - 26})`}
                  className="cursor-pointer"
                  onClick={() =>
                    setSelectedNode({
                      role: "Father",
                      name: tree.parents.father.name || "Not Specified",
                      detail: tree.parents.father.is_registered_patient
                        ? `Registered MediTrack Patient${tree.parents.father.nic ? ` • NIC: ${tree.parents.father.nic}` : ""}`
                        : tree.parents.father.nic
                          ? `NIC: ${tree.parents.father.nic}`
                          : "Unregistered Family Member",
                    })
                  }
                >
                  <rect
                    width="136"
                    height="52"
                    rx="10"
                    fill="#EFF6FF"
                    stroke="#2563EB"
                    strokeWidth="2"
                  />
                  <text x="68" y="21" textAnchor="middle" fill="#1D4ED8" fontSize="10" fontWeight="700">
                    FATHER (♂)
                  </text>
                  <text x="68" y="38" textAnchor="middle" fill="#0F172A" fontSize="11.5" fontWeight="700">
                    {(tree.parents.father.name || "Unknown").slice(0, 18)}
                  </text>
                </g>

                {/* Mother Node (Pedigree Rounded Pill/Circle Style) */}
                <g
                  transform={`translate(${motherX - 68}, ${parentY - 26})`}
                  className="cursor-pointer"
                  onClick={() =>
                    setSelectedNode({
                      role: "Mother",
                      name: tree.parents.mother.name || "Not Specified",
                      detail: tree.parents.mother.is_registered_patient
                        ? `Registered MediTrack Patient${tree.parents.mother.nic ? ` • NIC: ${tree.parents.mother.nic}` : ""}`
                        : tree.parents.mother.nic
                          ? `NIC: ${tree.parents.mother.nic}`
                          : "Unregistered Family Member",
                    })
                  }
                >
                  <rect
                    width="136"
                    height="52"
                    rx="26"
                    fill="#FDF2F8"
                    stroke="#DB2777"
                    strokeWidth="2"
                  />
                  <text x="68" y="21" textAnchor="middle" fill="#BE185D" fontSize="10" fontWeight="700">
                    MOTHER (♀)
                  </text>
                  <text x="68" y="38" textAnchor="middle" fill="#0F172A" fontSize="11.5" fontWeight="700">
                    {(tree.parents.mother.name || "Unknown").slice(0, 18)}
                  </text>
                </g>

                {/* Children Nodes (Current Patient + Linked Siblings) */}
                {childrenNodes.map((child, idx) => {
                  const cx = childPositions[idx];
                  return (
                    <g
                      key={child.key}
                      transform={`translate(${cx - 68}, ${childY - 28})`}
                      className="cursor-pointer"
                      onClick={() =>
                        setSelectedNode({
                          role: child.role,
                          name: child.name,
                          detail: child.detail,
                        })
                      }
                    >
                      <rect
                        width="136"
                        height="56"
                        rx="12"
                        fill={child.isCurrent ? "#ECFEFF" : "#FFFFFF"}
                        stroke={child.isCurrent ? "#0284C7" : "#94A3B8"}
                        strokeWidth={child.isCurrent ? "2.5" : "1.8"}
                      />
                      {child.hasExposure && (
                        <circle cx="124" cy="10" r="6" fill="#EF4444" />
                      )}
                      <text
                        x="68"
                        y="21"
                        textAnchor="middle"
                        fill={child.isCurrent ? "#0369A1" : "#475569"}
                        fontSize="9.5"
                        fontWeight="800"
                      >
                        {child.isCurrent ? "★ CURRENT PATIENT" : "SIBLING"}
                      </text>
                      <text x="68" y="39" textAnchor="middle" fill="#0F172A" fontSize="11.5" fontWeight="700">
                        {child.name.slice(0, 18)}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {selectedNode && (
                <div className="mt-2 px-3 py-2 rounded-lg bg-white border border-indigo-200 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <UserCheck className="w-4 h-4 text-indigo-600" />
                    <span className="font-bold text-slate-900">
                      {selectedNode.role}: {selectedNode.name}
                    </span>
                    <span className="text-slate-500">— {selectedNode.detail}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedNode(null)}
                    className="text-[11px] font-semibold text-slate-400 hover:text-slate-700"
                  >
                    Dismiss
                  </button>
                </div>
              )}
            </div>

            {/* Clinical Risk Summary Grid */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Hereditary Risks */}
              <div className="p-3.5 rounded-xl bg-purple-50/70 border border-purple-200/80 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-purple-900">
                  <Dna className="w-4 h-4 text-purple-600" />
                  <span>Hereditary Risks</span>
                </div>
                {Array.isArray(tree.hereditary_risks) && tree.hereditary_risks.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {tree.hereditary_risks.map((risk, i) => (
                      <span
                        key={i}
                        className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 border border-purple-200"
                      >
                        {String(risk)}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">No hereditary conditions recorded.</p>
                )}
              </div>

              {/* Family Drug Allergies */}
              <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200/80 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
                  <ShieldAlert className="w-4 h-4 text-rose-600" />
                  <span>Family Drug Allergies</span>
                </div>
                {Array.isArray(tree.family_allergies) && tree.family_allergies.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {tree.family_allergies.map((item, i) => {
                      const label =
                        typeof item === "string"
                          ? item
                          : `${item.allergen || "Allergen"}${item.relative ? ` (${item.relative})` : ""}`;
                      return (
                        <span
                          key={i}
                          className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 border border-rose-200"
                        >
                          {label}
                        </span>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-slate-500">No family drug allergies reported.</p>
                )}
              </div>

              {/* Household Infectious Exposures */}
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                  <HeartPulse className="w-4 h-4 text-amber-600" />
                  <span>Household Exposure</span>
                </div>
                {Array.isArray(tree.household_exposures) && tree.household_exposures.length > 0 ? (
                  <div className="space-y-1">
                    {tree.household_exposures.map((exp, i) => {
                      const label =
                        typeof exp === "string"
                          ? exp
                          : `${exp.disease || "Infection"}${exp.relative ? ` — ${exp.relative}` : ""}`;
                      return (
                        <div
                          key={i}
                          className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-900"
                        >
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>{label}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-[11px] text-emerald-700 font-medium">
                    Clear — No active household infections.
                  </p>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
