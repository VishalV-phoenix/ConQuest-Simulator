import test from "node:test";
import assert from "node:assert/strict";

import { stages as sdStages } from "../simulators/system-design/js/data/stages.js";
import { concepts as sdConcepts } from "../simulators/system-design/js/data/concepts.js";
import { MASTER_NODES as SD_NODES, buildTopology as sdBuildTopology } from "../simulators/system-design/js/engine/graph.js";

import { stages as aiStages } from "../simulators/ai-system-design/js/data/stages.js";
import { concepts as aiConcepts } from "../simulators/ai-system-design/js/data/concepts.js";
import { MASTER_NODES as AI_NODES, buildTopology as aiBuildTopology } from "../simulators/ai-system-design/js/engine/graph.js";
import { buildOnlinePath, buildIngestionPath, normalizeEdgeSpec } from "../simulators/ai-system-design/js/engine/flows.js";

function extractConceptTokens(text = "") {
  const ids = [];
  const pattern = /\{\{([a-z0-9-]+)(?:\|([^}]+))?\}\}/gi;
  let match;
  while ((match = pattern.exec(text)) !== null) {
    ids.push(match[1]);
  }
  return ids;
}

function edgeEndpoints(edge) {
  if (Array.isArray(edge)) return [edge[0], edge[1]];
  if (edge && typeof edge === "object") return [edge.from, edge.to];
  return [];
}

function checkSimulatorIntegrity({ name, stages, concepts, masterNodes, conceptsField }) {
  test(`${name}: stage and concept IDs are unique and well-formed`, () => {
    const stageIds = new Set();
    for (const stage of stages) {
      assert.equal(typeof stage.id, "number", `${name} stage missing numeric id`);
      assert.ok(!stageIds.has(stage.id), `${name} duplicate stage id: ${stage.id}`);
      stageIds.add(stage.id);
    }

    const conceptKeys = Object.keys(concepts);
    assert.ok(conceptKeys.length > 0, `${name} concepts should not be empty`);
    for (const key of conceptKeys) {
      const c = concepts[key];
      assert.ok(c && typeof c === "object", `${name} concept "${key}" must be an object`);
      assert.ok(typeof c.term === "string" && c.term.trim(), `${name} concept "${key}" missing term`);
      assert.ok(typeof c.what === "string" && c.what.trim(), `${name} concept "${key}" missing what`);
      assert.ok(typeof c.why === "string" && c.why.trim(), `${name} concept "${key}" missing why`);
      assert.ok(typeof c.cost === "string" && c.cost.trim(), `${name} concept "${key}" missing cost`);
    }
  });

  test(`${name}: all concept cross-references and {{tokens}} point to existing concepts`, () => {
    for (const [key, c] of Object.entries(concepts)) {
      for (const relId of c.related || []) {
        assert.ok(concepts[relId], `${name} concept "${key}" related ref "${relId}" does not exist`);
      }
      if (Array.isArray(c.vs)) {
        for (const pair of c.vs) {
          assert.ok(concepts[pair.with], `${name} concept "${key}" vs ref "${pair.with}" does not exist`);
        }
      }
    }

    for (const stage of stages) {
      for (const cid of stage[conceptsField] || []) {
        assert.ok(concepts[cid], `${name} stage ${stage.id} ${conceptsField} ref "${cid}" does not exist`);
      }

      const texts = [
        stage.intro,
        stage.fixSummary,
        stage.incident?.text,
        stage.question?.prompt,
        ...(stage.question?.options || []).flatMap((o) => [o.text, o.explanation, o.tradeoff])
      ];
      for (const txt of texts) {
        for (const tokenId of extractConceptTokens(txt)) {
          assert.ok(concepts[tokenId], `${name} stage ${stage.id} token "{{${tokenId}}}" does not exist in concepts`);
        }
      }
    }
  });

  test(`${name}: every MCQ has valid options and exactly one correct answer`, () => {
    for (const stage of stages) {
      assert.ok(stage.question, `${name} stage ${stage.id} missing question`);
      assert.ok(typeof stage.question.prompt === "string" && stage.question.prompt.trim(), `${name} stage ${stage.id} empty prompt`);
      const options = stage.question.options;
      assert.ok(Array.isArray(options) && options.length >= 2, `${name} stage ${stage.id} needs at least 2 options`);

      let correctCount = 0;
      for (const [idx, opt] of options.entries()) {
        assert.ok(typeof opt.text === "string" && opt.text.trim(), `${name} stage ${stage.id} option ${idx} empty text`);
        assert.ok(typeof opt.explanation === "string" && opt.explanation.trim(), `${name} stage ${stage.id} option ${idx} empty explanation`);
        assert.equal(typeof opt.correct, "boolean", `${name} stage ${stage.id} option ${idx} missing boolean correct`);
        if (opt.correct) correctCount += 1;
      }
      assert.equal(correctCount, 1, `${name} stage ${stage.id} must have exactly 1 correct option (got ${correctCount})`);
    }
  });

  test(`${name}: all topology node, edge, and focus references exist in MASTER_NODES`, () => {
    const checkNode = (id, ctx) => {
      assert.ok(masterNodes[id], `${name} ${ctx} references unknown node "${id}"`);
    };

    for (const stage of stages) {
      if (stage.initialTopology) {
        for (const id of stage.initialTopology.nodes || []) checkNode(id, `stage ${stage.id} initialTopology.nodes`);
        for (const e of stage.initialTopology.edges || []) {
          for (const id of edgeEndpoints(e)) checkNode(id, `stage ${stage.id} initialTopology.edges`);
        }
      }
      for (const blockName of ["setup", "fix"]) {
        const block = stage[blockName];
        if (!block) continue;
        for (const id of block.addNodes || []) checkNode(id, `stage ${stage.id} ${blockName}.addNodes`);
        for (const id of block.removeNodes || []) checkNode(id, `stage ${stage.id} ${blockName}.removeNodes`);
        for (const e of [...(block.addEdges || []), ...(block.removeEdges || []), ...(block.highlightEdges || [])]) {
          for (const id of edgeEndpoints(e)) checkNode(id, `stage ${stage.id} ${blockName} edge`);
        }
      }
      for (const id of stage.focus || []) {
        checkNode(id, `stage ${stage.id} focus`);
      }
    }
  });
}

checkSimulatorIntegrity({
  name: "Traditional System Design",
  stages: sdStages,
  concepts: sdConcepts,
  masterNodes: SD_NODES,
  conceptsField: "learnConcepts"
});

checkSimulatorIntegrity({
  name: "AI System Design",
  stages: aiStages,
  concepts: aiConcepts,
  masterNodes: AI_NODES,
  conceptsField: "concepts"
});

test("Traditional System Design: buildTopology succeeds for every stage pre/post fix", () => {
  for (let i = 0; i < sdStages.length; i++) {
    for (const includeFix of [false, true]) {
      const topo = sdBuildTopology(sdStages, i, includeFix);
      assert.ok(topo.nodes.length >= 2, `SD stage ${i + 1} (${includeFix}) should have >= 2 nodes`);
      for (const id of topo.nodes) {
        assert.ok(SD_NODES[id], `SD stage ${i + 1} unknown built node ${id}`);
      }
    }
  }
});

test("AI System Design: flows and buildTopology stay consistent across stages", () => {
  for (let i = 0; i < aiStages.length; i++) {
    for (const includeFix of [false, true]) {
      const topo = aiBuildTopology(aiStages, i, includeFix);
      assert.ok(topo.nodes.length >= 2, `AI stage ${i + 1} (${includeFix}) should have >= 2 nodes`);
      const edges = topo.edges.map(normalizeEdgeSpec);
      const path = buildOnlinePath(topo.nodes, edges, aiStages[i].traffic?.opts || {});
      assert.ok(Array.isArray(path.hops) && path.hops.length >= 1, `AI stage ${i + 1} (${includeFix}) should yield >= 1 flow hop`);
    }
  }

  const fullTopo = aiBuildTopology(aiStages, aiStages.length - 1, true);
  const fullEdges = fullTopo.edges.map(normalizeEdgeSpec);
  const ing = buildIngestionPath(fullTopo.nodes, fullEdges);
  assert.deepEqual(
    ing.map((h) => [h.from, h.to]),
    [
      ["docs", "chunker"],
      ["chunker", "embedder"],
      ["embedder", "vdb"]
    ]
  );
});
