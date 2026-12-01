const agentResult = $input.first().json;
const current = $('Calculate Costs and Audit').first().json;

let review = agentResult.output;
if (typeof review === 'string') {
  const jsonText = review.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  try {
    review = JSON.parse(jsonText);
  } catch {
    throw new Error('Review Agent returned invalid JSON. Execute the Review Agent again.');
  }
}
if (!review || !['review_required', 'budget_ready'].includes(review.status) || !Array.isArray(review.findings)) {
  throw new Error('Review output schema invalid. Execute the Review Agent again.');
}

// Always validate this execution's calculated audit, independently of model tool use.
const audit = current.audit;
if (!audit || audit.all_lines_priced !== true || audit.priced_line_count !== current.priced.length || audit.line_count !== current.priced.length) {
  throw new Error('Current pricing audit is incomplete. Execute Calculate Costs and Audit again.');
}
if (audit.foundation_types?.length !== 1 || audit.duplicate_families?.length || Math.abs(audit.flooring_sf - current.area_sf) > 0.1) {
  throw new Error('Current quantity audit failed. Review foundation, duplicate lines, and flooring totals.');
}
const total = current.totals?.base;
if (!total || !Number.isSafeInteger(total.total_cents) || total.total_cents !== total.direct_cents + total.soft_cents + total.overhead_profit_cents + total.contingency_cents) {
  throw new Error('Current budget totals do not reconcile. Execute Calculate Costs and Audit again.');
}

const auditCalls = (agentResult.intermediateSteps || []).filter(step => step.action?.tool === 'Estimate_Audit');
const missingFreshToolCall = auditCalls.length === 0;
const incompleteCoverage = (current.verification?.coverage || []).some(category => category.status !== 'complete');
const assumedGeometry = current.takeoff.assumptions.some(assumption => /footprint_|perimeter_|partition_|Roof pitch/.test(assumption));
if (missingFreshToolCall || incompleteCoverage || assumedGeometry || review.findings.some(finding => finding.severity === 'high')) {
  review.status = 'review_required';
}

return [{
  json: {
    ...current,
    review,
    review_tool_calls: auditCalls.length,
    review_audit_source: missingFreshToolCall ? 'current_execution_calculation_audit' : 'agent_tool_and_current_execution_calculation_audit',
    review_audit_fallback: missingFreshToolCall,
    output: 'Preliminary budget: $' + (total.total_cents / 100).toLocaleString('en-US', {maximumFractionDigits: 0}) + '; ' + review.status + '. Download the PDF for assumptions and exclusions.'
  }
}];

