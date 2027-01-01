# Kaggle Training 3: all three models in one notebook

`train_all_three.ipynb` trains the **Baseline CNN**, the **Siamese CNN** and the **Siamese ViT** in one Kaggle session with two T4 GPUs:

- **First T4:** the Baseline CNN, then the Siamese CNN.
- **Second T4:** the Siamese ViT, at the same time.

It replaces running the three notebooks in `training/` one by one. Those notebooks are unchanged and still work.

If you have never used Kaggle, first follow steps 1 to 4 of `training/README.md` (sign up, verify your phone, add the dataset). Then come back here.

## What we changed, and why

| What | Before (`training/`) | Now (this folder) | Why |
|---|---|---|---|
| Notebooks | 3, one per model, one GPU each | 1 for all three, both GPUs | One session, one copy of the data, both T4s busy |
| Images | Cut to JPEG files, decoded again for every batch by 4 CPU workers | Cut once at the start and kept as raw pixels, part in RAM and the rest on the scratch disk | Nothing is decoded while the models train |
| Random changes (shift, flips, turns, brightness, contrast, colour, blur) | On the CPU, one image at a time | On the GPU, a whole batch at once | The CPU was the slow part |
| Loading during training | DataLoader workers | A background thread copies the next batches to the GPU ahead of time, and reads the next disk piece into RAM while the GPU works on the current one (double buffering) | The GPU should never wait for data |
| Early stopping | Stopped after 3 epochs with no gain on new disasters | None: every model trains all 12 epochs | The Siamese CNN run of Dec 28 stopped at epoch 5 while its training score was still rising, before its learning rate had come down |
| Best model | Saved at the epoch with the best new-disaster F1 | Same | Later epochs can overfit, so the test uses the best epoch |

What did **not** change: the buildings, the split (Mexico City and Palu for the test, Joplin and Nepal for new-disaster validation), the training trims (one undamaged per damaged building, half of each fire disaster), the seed, the models, their batch sizes and learning rates, the loss, the class weights, the kind and strength of every random change, and the scoring. So the scores can be compared with the single notebooks, with two small differences. The single notebooks stored each building as a JPEG (quality 92) before training, and this one keeps the exact pixels, so the pictures are very slightly sharper. And batches are drawn within one piece at a time, so each epoch skips up to 63 leftover buildings per piece, a different few each epoch.

**Why no other setting changed.** The Dec 28 Siamese CNN run does not show underfitting: its same-disaster score peaked at epoch 3 while its training score kept rising, which is the start of overfitting. It stopped at epoch 5, with the learning rate still at about 70% of its peak. Running all 12 epochs, down to a low learning rate, is the change that evidence supports. The Baseline CNN will always score lower, because it never sees the before image, and the verdict cell may call it underfitting for that reason alone.

## How the images reach the GPUs

1. **Unpack (cell "1. Unpack", CPU only).** Every building is cut from its before and after tiles, resized to 240 x 240, and kept as raw pixels: 240 x 480 x 3 bytes, about 0.35 MB per building. The training set is about 109,000 buildings, so about 38 GB. It is split into pieces of 3 GB, each a random mix of all disasters and grades.
2. **RAM first, then disk.** The cell reads how much RAM is free and keeps as many pieces in RAM as fit, leaving 8 GB spare plus room for two pieces coming from disk. The rest go to the scratch disk `/tmp/unpacked`, which is not part of the saved output, so Kaggle's 20 GB output limit does not apply. Test buildings go to disk. If the disk is too small, the last pieces are kept as JPEG and decoded in the background; the cell prints a warning if that happens.
3. **Training.** Every epoch, the pieces come in a new random order and the buildings inside each piece are shuffled. A background thread copies the next 6 batches to the GPU while it works. When a new piece starts, the next disk piece is read into RAM. All three models read the same single copy.
4. **On the GPU.** Each batch arrives as raw pixels. The GPU shifts the before image, flips, turns, changes brightness, contrast and colour, blurs one building in five, and normalises. These are the same changes with the same odds as before, just done for the whole batch at once.

## The notebook, cell by cell

Every cell has a short "What it does" and "Why" above it. The three cells that matter:

- **1. Unpack:** cuts every building once. CPU only, before any GPU work.
- **2. Load:** downloads the three models, puts each on its GPU, times the loading, shows a batch after the random changes, and checks that each model can learn 16 buildings.
- **3. Train:** trains all three. Lines start with the model's name.

Before them come settings and checks (find the data, count the buildings, split). After them come the results: training curves, overfitting verdict, calibration, the test on Mexico City and Palu, the worst mistakes, and the model-against-model comparisons.

## Run it on Kaggle

1. Go to kaggle.com, **Create, New Notebook**. Then **File, Import Notebook**, and upload `train_all_three.ipynb` from this folder.
2. **Add Input** (right side): search `qianlanzz/xbd-dataset` and add it.
3. **Settings:** Accelerator **GPU T4 x2**, Internet **On**. Set both before you run anything. Changing the accelerator restarts the session and wipes everything unpacked, so the GPU has to be on from the first cell. The unpack cell uses the CPU only, so the GPUs sit idle for those minutes; the cell prints how long that was.
4. **Save Version** (top right), choose **Save & Run All (Commit)**, then **Save**. This runs the whole notebook in the background, even if you close the browser, and keeps every output.
5. Watch it under **View Active Events**, or open the version's **Logs**.

## What to check in the output

- **Settings cell:** 2 GPUs, the free RAM and the free scratch disk.
- **1. Unpack:** where each set went (RAM, disk, or JPEG), and how many minutes the unpacking took.
- **2. Load:** how fast a piece comes from disk ("a 10 GB piece takes about N s"), how fast 10 GB reaches each GPU, and "PASSED, it can learn" for all three models.
- **3. Train:** each epoch line ends with "GPU waited for data N s". Close to zero means the loading keeps up. Training and validation scores are printed side by side after every epoch.

## How long it takes

Not measured on a T4 yet: the notebook prints the speed after 50 steps of each model. The first T4 runs 24 epochs (12 for each CNN) and the second runs 12 ViT epochs. The notebook starts no epoch that would end after 10 hours, judged by the last epoch's time (a model's first epoch is allowed 1.5 hours), so it should end well inside Kaggle's 12-hour limit.

**If it pauses before the end, nothing is lost.** Each model saves itself after every epoch. Open the notebook, **Add Input, Your Work**, add this notebook's own last version, and Save & Run All again. Each model continues from where it stopped, and finished models are not trained again. Do **not** add the outputs of the single notebooks in `training/` as inputs: this notebook ignores their checkpoints, because they stopped early.

## Output files

For each model (`baseline_cnn`, `siamese_cnn`, `siamese_vit`): `_best.pt` (best weights), `_last.pt` (for continuing), `_history.csv` (every epoch), `_curves.png`, `_reliability.png`, `_test_results.csv`, `_test_predictions.csv`, `_confusion_<event>.png`, `_mistakes_<event>.png`, `_summary.json`. Also `all_three_test_results.csv` and `loading_times.json` (unpack time, where the pieces went, disk read speed).

## What was tested, and what was not

Tested here on a CPU, with a small fake dataset: the whole notebook runs from start to end, with all pieces in RAM and with all pieces on disk, for all three models, and a second run continues from the saved checkpoints. An Opus review of the code found one bug (old checkpoints could be picked up and skip training) and five smaller problems, all fixed. It also checked the GPU image changes against torchvision: they match exactly (blur within 0.0000003). Not tested: a real T4 run, the real xBD data, Kaggle's RAM and scratch disk sizes, and the GPU timings. The first real run will show them.
