# Training on Kaggle, step by step

This guide takes you from no Kaggle account to a finished training run. Follow it in order. You do not need to install anything on your computer.

## What this project is

**Unseen Quake** grades damage to buildings after an earthquake, from satellite images taken before and after it. For every building, a model gives one of four grades:

| Grade | Meaning |
|---|---|
| 0 | No damage |
| 1 | Minor damage |
| 2 | Major damage |
| 3 | Destroyed |

The hard part is that the models are tested on earthquakes they **never saw in training**: Mexico City 2017 and Palu 2018. That is how it would work in real life, where every new disaster is a place the model has never seen.

We compare three models. This folder has one notebook for each:

| Notebook | Model | What it looks at |
|---|---|---|
| `1_baseline_cnn.ipynb` | EfficientNet-B0 (a CNN) | Only the after image |
| `2_siamese_cnn.ipynb` | The same CNN, used twice | The before and after images, compared |
| `3_siamese_vit.ipynb` | DINOv2 ViT-S (a Vision Transformer), used twice | The before and after images, compared with attention |

All three use the **same dataset, the same buildings and the same train, validation and test split**, so their scores can be compared fairly. The question we answer is whether seeing the before image helps, and whether the transformer helps more than the CNN.

The other part of the project is the P-wave track: a simulated seismic station that detects an earthquake from its first wave and opens a job on the dashboard. That lives in `frontend/` and does not need Kaggle.

## What you need

- A computer with a browser. A phone is not enough for the Kaggle editor.
- A phone that can receive an SMS, for one verification code.
- About 15 minutes to set up. Training itself then runs on its own for several hours.

## Step 1: Create a Kaggle account

1. Go to [kaggle.com](https://www.kaggle.com) and click **Register** (top right).
2. Sign up with your Google account or with an email address.
3. If you used email, open the confirmation email from Kaggle and click the link in it.
4. Accept the terms when Kaggle asks.

## Step 2: Verify your phone number

Without this, Kaggle will not let you use a GPU or the internet in a notebook, and training will fail.

1. Click your profile picture (top right), then **Settings**.
2. Find **Phone verification** and click **Verify**.
3. Choose your country, type your phone number and request the code.
4. Type the code from the SMS into Kaggle.

When it worked, the settings page shows your phone as verified. You only do this once.

## Step 3: Download the notebook from GitHub

1. Open this repository on GitHub and go into the `training` folder.
2. Click the notebook you are going to run, for example `1_baseline_cnn.ipynb`.
3. Click the **Download raw file** button (the arrow pointing down, at the top right of the file view). The `.ipynb` file saves to your computer.

## Step 4: Import the notebook into Kaggle

1. On Kaggle, click **Create** (the plus button on the left), then **New Notebook**. An empty notebook opens.
2. In the menu at the top, click **File**, then **Import Notebook**.
3. Choose the `.ipynb` file you downloaded and click **Import**. The empty notebook is replaced by ours.
4. Click the title at the top left and rename it to match the file, for example `1_baseline_cnn`. This makes it easy to find later.

## Step 5: Attach the dataset

The satellite images are already on Kaggle, about 34 GB. You attach them; you do not download anything.

1. On the right side of the notebook, find **Input** and click **Add Input**.
2. Search for `xbd-dataset`.
3. Pick the one by **qianlanzz** and click the **plus** button next to it.
4. Close the search. `xbd-dataset` now shows under Input.

## Step 6: Turn on the GPU and the internet

Still in the right-hand panel, under **Session options** (or **Settings**):

1. **Accelerator:** choose **GPU T4 x2**. Confirm if Kaggle asks.
2. **Internet:** switch it **On**. The notebook needs it to download the pretrained model weights.

If the Internet switch is greyed out, your phone is not verified yet. Go back to Step 2.

## Step 7: Start training with Save Version

Do **not** sit and press Run on each cell. Use **Save Version**, so the run happens in the background, keeps going if you close the browser, and keeps all the output files.

1. Click **Save Version** at the top right.
2. Choose **Save & Run All (Commit)**.
3. Click **Save**.

Kaggle now runs the whole notebook from top to bottom on its own. You can close the tab and turn off your computer.

## Step 8: Watch it run

1. Open your notebook's page on Kaggle (your profile, then **Code**, or the bell and **Active Events** at the bottom left).
2. A running version shows as **Running**. Click it, then **Logs**, to see what it is printing.
3. Every cell prints what it did. Near the start, look for the GPU name (Tesla T4) and the building counts. A line that starts with `WARNING` or `NO GPU` means something is wrong; see the problems section below.
4. During training it prints progress four times per epoch and a short line after each epoch.

A full run takes several hours. Kaggle stops any run at 12 hours, and the notebook is built for that: it starts no new epoch after 10 hours.

## Step 9: Get the results

When the version shows **Successful** (or **Complete**):

1. Open that version of the notebook.
2. Click the **Output** tab. These files are there, where `MODEL` is `baseline_cnn`, `siamese_cnn` or `siamese_vit`:

| File | What it is |
|---|---|
| `MODEL_test_results.csv` | **The main result.** Scores on Mexico City and Palu |
| `MODEL_summary.json` | Settings used, the temperature, and the overfitting verdict |
| `MODEL_history.csv` | Scores after every epoch |
| `MODEL_confusion_EVENT.png` | Which grades get mixed up, per test event |
| `MODEL_reliability.png` | Whether the confidence numbers can be trusted |
| `MODEL_mistakes_EVENT.png` | The most confident wrong answers, with pictures |
| `MODEL_best.pt` | The trained model (the best epoch) |
| `MODEL_last.pt` | The latest checkpoint, used to continue a stopped run |

3. Download the whole output with the download button, or single files by clicking them.

### How to read the results

- **Do not trust accuracy alone.** Mexico City has very few damaged buildings, so a model that always says "No damage" gets about 99% accuracy. That number means nothing.
- Look at **Damage AP** and **F1 damaged vs not** for Mexico City, and the per-grade F1 for Palu. The notebook explains each number above its table.
- Check the **overfitting or underfitting verdict** printed in section 11 of the log, also saved in `MODEL_summary.json`.

## If Kaggle stops the run at 12 hours

Nothing is lost. The notebook saves a checkpoint after every epoch.

1. Open the notebook and click **Edit**.
2. Click **Add Input**, choose **Your Work** (or **Notebooks**), and add **this same notebook's output**.
3. Click **Save Version**, then **Save & Run All (Commit)** again.

It finds `MODEL_last.pt` in that input and continues from the last finished epoch.

## Comparing the three models

Each notebook compares itself with the one before it, if you give it that notebook's results:

- When you run `2_siamese_cnn`, also add the finished output of `1_baseline_cnn` as an input (Add Input, Your Work).
- When you run `3_siamese_vit`, add the finished output of `2_siamese_cnn`.

If you skip this, training still works; the notebook just prints that it found no earlier results to compare with.

## Who runs what

We have two Kaggle accounts with two T4 GPUs each. Each notebook uses one GPU. Agree with your teammate who runs which notebook, so no model is trained twice. One way to split it:

- **Account 1:** `1_baseline_cnn`
- **Account 2:** `2_siamese_cnn`, then `3_siamese_vit`

Kaggle gives each account a weekly GPU allowance, about 30 hours. Your profile shows how much is left. Do not leave an interactive session open with the GPU on while you are not using it; it uses up the allowance.

## Common problems

| What you see | What to do |
|---|---|
| Internet switch is greyed out | Verify your phone number (Step 2) |
| `Could not download the pretrained weights` | Turn **Internet On** in the right-hand panel, then Save Version again |
| `NO GPU` in the first cell | Set **Accelerator** to **GPU T4 x2**, then Save Version again |
| `Mexico City is missing` or `WARNING, not in the mounted data` | The dataset is not attached, or the wrong one is. Add `xbd-dataset` by qianlanzz (Step 5) |
| The run stopped at 12 hours | See "If Kaggle stops the run at 12 hours" above |
| No GPU hours left this week | Wait for the weekly reset, or use the other account |
| Out of memory (`CUDA out of memory`) | In the first code cell, lower `BATCH` from 64 to 32, then Save Version again |

If anything else goes wrong, copy the last 20 lines of the log and send them to your teammate.
