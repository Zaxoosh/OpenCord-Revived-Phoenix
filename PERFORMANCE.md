# Windows preview performance

These measurements describe one local spot check on 29 November 2026. The test PC ran Windows 11 23H2 on an AMD Ryzen 7 7800X3D. The Electron side used the local Discord desktop 1.0.9270 installation with the legacy OpenCord bootstrap configured. The Phoenix side used Discord Phoenix 0.1.0.2208, Sunbird 2026.11.28.2235-23fa1ac, and the three OpenCord ports from this preview.

Both clients were open during sampling. After a 25-second wait from opening Electron, the test took five paired samples two seconds apart. Each sample sums the Windows private bytes for the Discord processes under each client’s installation directory, expressed in MiB. Private bytes track private committed memory, which can differ from the physical memory shown in Task Manager.

| Sample | Electron private memory (MiB) | Phoenix private memory (MiB) |
| --- | ---: | ---: |
| 1 | 1,699.4 | 340.3 |
| 2 | 1,688.1 | 340.3 |
| 3 | 1,687.1 | 350.4 |
| 4 | 1,657.2 | 349.2 |
| 5 | 1,664.4 | 348.9 |
| **Median** | **1,687.1** | **348.9** |

Windows reported six Electron client processes and one Phoenix client process in each sample. The Phoenix median was 79.3% lower. Plugin sets and visible views differed, and these values describe idle memory on this PC. Startup observations in the README come from [Discord’s Project Phoenix demo](https://www.youtube.com/watch?v=zgdPbgWaobQ).
