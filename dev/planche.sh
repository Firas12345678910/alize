# planche : T=etiquette
cd dev/out && "${FF:-ffmpeg}" -v error -y $(for c in 0 3 6; do for i in torch lantern null; do echo -i lum-$1-$c-$i.png; done; done) -filter_complex "[0][1][2]hstack=3[a];[3][4][5]hstack=3[b];[6][7][8]hstack=3[c];[a][b][c]vstack=3,scale=1700:-1" lum-$1.png
