# MemoryBridge Research Lab

Build MEMORYBRIDGE AI — The Continual Learning Research Lab



You are building a serious, research-oriented, fully functional web application named MEMORYBRIDGE AI.



Tagline: Learning New Things Without Losing Old Knowledge.



Core research question:

How does limited memory capacity affect the trade-off between learning new information and retaining previously learned knowledge?



Central research feature: MEMORY CLIFF DETECTOR

Discover how memory constraints affect continual learning, identify sharp declines in knowledge retention, and estimate the minimum memory budget required to maintain a chosen retention target.



This is an AI + Neuroscience / Cognitive Science research prototype for the NeuroAI Hackathon.



Do not build a generic AI chatbot, static landing page, mock dashboard, or visual-only simulation. Build a real computational experiment platform where machine-learning models actually train, update their parameters, and produce measurable results.



---



1. Core Product Requirements



Build a polished, responsive web application with these main sections:



1. Research Overview

2. Experiment Lab

3. Memory Cliff Detector

4. Results & Analysis

5. Research Report

6. Experiment History

7. Methodology & Limitations



Use React, TypeScript, Vite, and Tailwind CSS.



Use a browser-based implementation. No paid API, external AI service, API key, or backend should be required.



Use local browser storage for experiment history where appropriate.



The application must work without user registration or login.



2. Scientific Foundation



The project explores continual learning and catastrophic forgetting.



Use three learning approaches:



A. Naive Sequential Learning



- Train on tasks sequentially.

- Do not preserve old training examples.

- Do not apply special anti-forgetting regularization.

- Demonstrate how learning later tasks can affect performance on earlier tasks.



B. Experience Replay



- Maintain a bounded memory buffer containing selected examples from previously learned tasks.

- Replay stored examples during subsequent training.

- Respect the configured memory capacity.

- The buffer must actually be bounded. Never secretly retain the entire previous dataset.



C. Synaptic Consolidation-Inspired Learning (EWC-style)



- Implement a simplified but mathematically meaningful Elastic Weight Consolidation approach.

- Estimate diagonal parameter importance using squared gradients or an appropriate diagonal Fisher approximation on previously learned task data.

- Add a parameter-protection penalty when training subsequent tasks.

- Allow a configurable regularization strength.

- Do not implement simple weight freezing and incorrectly label it EWC.



Clearly document the simplifications and assumptions.



All three methods must use actual model training and parameter updates. Do not generate fabricated accuracy values or simulate training progress.



3. Actual Machine Learning Engine



Implement a small neural network directly in TypeScript.



Requirements:



- Real forward propagation.

- Real loss calculation.

- Real gradient calculation and backpropagation.

- Real parameter updates.

- Deterministic experiment seeds.

- Consistent model architecture across methods.

- Reproducible training configurations.

- Separate training and test datasets.

- No test-data leakage into training or replay memory.



Use a small, computationally efficient multilayer perceptron.



Use a clearly documented synthetic benchmark consisting of multiple sequential classification tasks.



The synthetic data must be generated algorithmically and deterministically from the selected seed. Label it clearly as synthetic research data.



Do not claim that synthetic tasks are real neuroscience observations, patient data, or biological brain recordings.



4. Sequential Learning Benchmark



Create a meaningful multi-task benchmark.



The model should learn multiple classification tasks in sequence.



For example:



- Task 1: One classification boundary or pattern.

- Task 2: A different classification boundary or pattern.

- Task 3: A more challenging classification pattern.



Ensure tasks are sufficiently different to make forgetting measurable.



Use separate test sets for every task.



After each task is learned, evaluate the model on all previously learned tasks.



Store the complete task-by-task accuracy matrix.



The benchmark must be reproducible with a fixed seed.



Keep the dataset and training workload small enough to run in a normal browser.



5. MEMORY CLIFF DETECTOR — The Main Research Contribution



This must be a central feature, not a decorative graph.



Allow the user to evaluate multiple memory budgets, such as:



0, 5, 10, 20, and 50 stored examples.



For each memory budget:



- Run the actual continual learning experiment.

- Evaluate all three learning approaches.

- Record new-task learning performance.

- Record old-task retention.

- Calculate forgetting.

- Record actual memory usage.

- Compare the resulting outcomes.



Use identical benchmark conditions and fixed seeds for fair comparisons.



Calculate:



Average Accuracy

Mean accuracy across all tasks learned so far.



Forgetting

For each previous task, calculate the difference between its best recorded accuracy after learning and its current accuracy.



Retention

Measure how well the model preserves performance on previously learned tasks.



New Learning Performance

Measure performance on the most recently learned task.



Memory Utilization

Show the number of stored examples and the configured memory capacity.



Memory Cliff Analysis



Implement a real analysis procedure that:



- Compares retention across increasing memory budgets.

- Identifies unusually large drops in retention as memory decreases.

- Uses a documented threshold or change-detection rule.

- Reports the detected memory cliff only when the observed results support it.

- If no meaningful cliff is detected, explicitly report that no clear cliff was found.

- Estimates the minimum memory budget needed to achieve a user-selected retention target, if the tested budgets provide enough evidence.



Never force a cliff to appear.



Never invent a minimum memory requirement.



If the experiment does not provide sufficient evidence, say so.



Present the findings using interactive charts and clear explanatory text.



6. Experiment Lab



Create an interactive experiment configuration panel.



Allow users to configure:



- Learning method.

- Memory budget.

- Number of sequential tasks.

- Training epochs.

- Learning rate.

- Random seed.

- EWC regularization strength.

- Retention target.



Include:



- Start Experiment button.

- Real training progress.

- Current task indicator.

- Training status.

- Cancel or safely stop experiment if feasible.

- Clear error messages.



The displayed progress must reflect actual computation, not a fake timer.



Disable conflicting actions while an experiment is running.



7. Results & Analysis Dashboard



Show:



- Per-task accuracy.

- Accuracy after each sequential task.

- Forgetting measurements.

- Retention measurements.

- Average accuracy.

- Memory budget.

- Comparison of the three learning methods.



Create useful charts:



1. Task accuracy matrix or heatmap.

2. Accuracy across sequential tasks.

3. Retention versus memory budget.

4. Forgetting versus memory budget.

5. Learning-versus-retention trade-off.



All charts must use actual experiment results.



Include clear labels, units, legends, and explanations.



Do not show hardcoded sample results as if they were real experiments.



Before any experiment has run, show a meaningful empty state explaining how to start.



8. Research Report Generator



Generate a research report from actual saved experiment results.



Include:



- Research question.

- Hypothesis.

- Experimental setup.

- Dataset description.

- Learning methods.

- Configuration and random seed.

- Results.

- Accuracy and forgetting metrics.

- Memory budget comparison.

- Memory Cliff Detector findings.

- Limitations.

- Future research directions.



The report must distinguish measured findings from interpretations.



Do not use an LLM to fabricate explanations or conclusions.



Do not claim that the results prove how the human brain works.



Allow exporting:



- CSV experiment results.

- JSON experiment configuration and results.

- A readable research report, preferably Markdown.



9. Experiment History



Save completed experiment configurations and actual results locally.



Allow users to:



- Review previous experiments.

- Compare saved experiments.

- Delete individual experiments.

- Export experiment records.



Do not save incomplete experiments as completed results.



10. Scientific Methodology & Limitations



Add a dedicated methodology page explaining:



- What continual learning means.

- What catastrophic forgetting means.

- Why memory constraints matter.

- How experience replay works.

- What EWC-style regularization attempts to achieve.

- How the synthetic benchmark is constructed.

- How accuracy, retention, and forgetting are calculated.

- How Memory Cliff Detector identifies changes.

- What the experiment cannot establish.



Explicitly state:



"This application is a computational research prototype inspired by concepts in neuroscience and continual learning. It does not simulate the human brain, diagnose neurological conditions, or establish biological mechanisms."



Do not claim that the algorithms are novel.



The potential research contribution is a transparent, reproducible comparison of established learning strategies under controlled memory constraints.



11. Visual Design



Create a professional scientific research interface.



Visual direction:



- Dark research-lab interface.

- Deep navy / charcoal background.

- Subtle cyan and blue accents.

- High-contrast typography.

- Clean scientific charts.

- Carefully organized cards and panels.

- Responsive desktop and mobile layouts.

- Subtle transitions only where useful.



Avoid:



- Generic AI landing-page design.

- Excessive gradients.

- Unnecessary animations.

- Fake neural-network imagery used as a substitute for functionality.

- Decorative metrics without experimental data.



The interface should feel like a real computational research workspace.



12. Technical Quality and Reliability



Important:



- Use TypeScript types for experiment configurations and results.

- Keep the machine-learning engine separate from UI components.

- Make experiment calculations testable.

- Handle invalid configurations.

- Handle training errors.

- Avoid memory leaks and unnecessary rendering.

- Keep the browser responsive during experiments; use a Web Worker if practical.

- Make all interactive controls functional.

- Ensure charts update when actual results become available.

- Ensure local experiment history persists after refresh.

- Do not include fake API calls, mock endpoints, placeholder results, or simulated machine-learning outputs.



If a feature cannot be implemented reliably, do not pretend it works. Explain the limitation in the interface or methodology.



13. Acceptance Tests — Required Before Completion



Verify the following:



1. A user can run a complete experiment without signing in.

2. The neural network actually trains.

3. Model parameters change during training.

4. Naive sequential learning does not use a replay buffer or EWC penalty.

5. Replay uses a genuinely bounded memory buffer.

6. EWC-style learning uses a meaningful parameter-importance penalty.

7. The same seed and configuration produce reproducible results.

8. Each task has a separate test set.

9. The application records performance on old tasks after subsequent tasks.

10. Memory budget changes affect the actual experiment configuration.

11. Memory Cliff Detector derives its findings from measured results.

12. No cliff is reported when the data does not support one.

13. Charts use actual results.

14. Reports use actual experiment records.

15. CSV and JSON exports contain real experiment data.

16. Saved experiments remain available after refreshing the page.

17. The application works on mobile and desktop.

18. No major console errors or broken interactions remain.



14. Implementation Priority



Build in this order:



Priority 1: Actual neural network, benchmark, training engine, and evaluation.



Priority 2: Three learning methods with meaningful implementations.



Priority 3: Memory Cliff Detector and multi-budget experiments.



Priority 4: Results dashboard, charts, and research reports.



Priority 5: Experiment history, exports, methodology, and visual refinement.



Do not sacrifice the correctness of the research engine for visual polish.



Do not stop after building the landing page or dashboard.



Do not ask me to choose between these requirements. Use your best engineering judgment and implement the complete functional MVP.



At the end, provide a concise implementation summary identifying:



- What actually works.

- What was tested.

- Any known limitations.

- Any remaining incomplete functionality.



Final objective: Build MEMORYBRIDGE AI as a credible, reproducible, browser-based continual learning research laboratory, with the Memory Cliff Detector as its defining feature.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/bd14b673-6278-4444-ba4a-1ed22efe84c3).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
