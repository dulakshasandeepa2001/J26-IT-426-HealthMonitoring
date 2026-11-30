"use client";

import { PageFrame } from "./PageFrame";
import { ClinicalFormulary } from "./ClinicalFormulary";

// The earlier pilot catalogue UI (influenza/chickenpox entries, condition-scope
// reviews and the name checker) was removed from this page. Its backend data is
// kept because the Algorithmic Screening Engine tab and the patient-history name
// clarification still read it.
export default function MedicineKnowledge() {
  return (
    <PageFrame
      title="Medicine Knowledge"
      description="Candidate medicines, age/weight doses, allergy groups, interactions and avoid rules for the supported conditions. This knowledge base drives the medicine ranking and safety checks."
    >
      <ClinicalFormulary />
    </PageFrame>
  );
}
