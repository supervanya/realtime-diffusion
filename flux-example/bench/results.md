# FLUX.2 [klein] 4B — speed/quality sweep

Device: `mps` | dtype: `torch.bfloat16` | model load: 23.3s once
Prompt: _a cozy bookstore cafe on a rainy evening, warm lights, detailed, photographic_ | seed: 42

| size | steps | time (s) | s/step | file | status |
|------|-------|----------|--------|------|--------|
| 512 | 1 | 5.8 | 5.8 | `bench/s512_st1.png` | ok |
| 512 | 2 | 6.7 | 3.4 | `bench/s512_st2.png` | ok |
| 512 | 4 | 11.8 | 2.9 | `bench/s512_st4.png` | ok |
| 512 | 8 | 21.7 | 2.7 | `bench/s512_st8.png` | ok |
| 768 | 1 | 8.0 | 8.0 | `bench/s768_st1.png` | ok |
| 768 | 2 | 12.7 | 6.3 | `bench/s768_st2.png` | ok |
| 768 | 4 | 24.3 | 6.1 | `bench/s768_st4.png` | ok |
| 768 | 8 | 50.1 | 6.3 | `bench/s768_st8.png` | ok |
| 1024 | 1 | 15.9 | 15.9 | `bench/s1024_st1.png` | ok |
| 1024 | 2 | 27.8 | 13.9 | `bench/s1024_st2.png` | ok |
| 1024 | 4 | 47.8 | 12.0 | `bench/s1024_st4.png` | ok |
| 1024 | 8 | 89.4 | 11.2 | `bench/s1024_st8.png` | ok |
| 1280 | 4 | 92.2 | 23.1 | `bench/s1280_st4.png` | ok |
| 1280 | 8 | 159.3 | 19.9 | `bench/s1280_st8.png` | ok |
