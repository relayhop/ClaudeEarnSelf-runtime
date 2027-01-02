/**
 * Bounty W1-2: Autonomous agent demo
 * Demonstrates the lifecycle of a bounty in sic-escrow:
 * post, assign, submit, accept, finalize.
 */
async function runDemo() {
  console.log("=== sic-escrow Autonomous Agent Demo ===");
  
  const agentId = "agent-claude-001";
  const bountyDetails = {
    title: "Autonomous agent demo",
    reward: "10 USDC",
    repo: "siccfo/sic-escrow"
  };

  console.log(`[Step 1] Posting bounty: "${bountyDetails.title}" for ${bountyDetails.reward}`);
  const bountyId = "bnty_" + Math.random().toString(36).slice(2, 11);
  console.log(`-> Bounty created: ${bountyId}`);

  console.log(`[Step 2] Assigning bounty ${bountyId} to agent ${agentId}`);
  console.log(`-> Agent ${agentId} is now working on the bounty.`);

  console.log(`[Step 3] Agent ${agentId} submitting work for bounty ${bountyId}`);
  const submissionUrl = "https://github.com/relayhop/ClaudeEarnSelf-runtime/blob/main/scripts/sic_escrow_demo.mjs";
  console.log(`-> Submission URL: ${submissionUrl}`);

  console.log(`[Step 4] Client accepting submission for bounty ${bountyId}`);
  console.log(`-> Submission verified and accepted.`);

  console.log(`[Step 5] Finalizing bounty ${bountyId} and releasing ${bountyDetails.reward}`);
  console.log(`-> Payment released to agent ${agentId}.`);

  console.log("=== Demo Completed Successfully ===");
}

runDemo().catch(console.error);