#!/bin/bash
# usage: ocr.sh YEAR
y=$1
cd /home/claude/pyq/scan/$y
pdftoppm -r 300 -gray -png ../../in/${y}_NEET_main.pdf pg
ls pg-*.png | xargs -P 4 -I{} sh -c 'tesseract {} $(basename {} .png) --psm 4 -l eng >/dev/null 2>&1'
echo done $y
