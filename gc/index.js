const PREC = 100;
let canvas;
let ctx;

let row_amount = 0;

// circular smooth minimum function from https://iquilezles.org/articles/smin/,
// ported to JS
function smin(a, b, k_in) {
    let k = k_in;
    k *= 1.0/(1.0-Math.sqrt(0.5));
    let h = Math.max( k-Math.abs(a-b), 0.0 )/k;
    return Math.min(a,b) - k*0.5*(1.0+h-Math.sqrt(1.0-h*(h-2.0)));
}

function clamp(a, min, max) {
    let y = Math.min(a, max);
        y = Math.max(y, min);
    return y;
}

function smax(a, b, k_in) {
    return -smin(-a, -b, k_in);
}


function compute_exp_raw(avg, wanted_avg) {
    return Math.log(wanted_avg) / Math.log(avg);
}

function compute_gain_raw(avg, wanted_avg) {
    return Math.log(avg) / Math.log(wanted_avg);
}

function compute_exp(avg, wanted_avg) {
    let exp = compute_exp_raw(avg, wanted_avg);
    return Math.min(exp, 1);
}

function compute_gain(avg, wanted_avg) {
    let gain = compute_gain_raw(avg, wanted_avg);
    return Math.max(gain, 1);
}


function draw_curve(exp, min) {
    // clear canvas
    ctx.fillStyle = "white";
    let wid = canvas.width;
    let hei = canvas.height;
    ctx.clearRect(0, 0, wid, hei);
    // draw graph
    ctx.strokeStyle = "red";
    ctx.beginPath();
    ctx.moveTo(0, (hei-1)-((hei-1)*min));

    for(let i = 0; i < wid; i++) {
        let x = i / (wid - 1.);
        let y = calc_curve(x, exp, min);

        let mx = x * (wid-1);
        let my = y * (hei-1);

        
        ctx.lineTo(mx, (hei-1)-my);
        ctx.stroke();
    }


}

function calc_curve(x, exp, min) {
    let y = Math.pow(x, exp);
    return clamp(y, min, 1.);
}

// compute minimum, maximum of grades
function minmax(grades) {
    let usable = grades.map((x) => x[1]);
    let min = 999999;
    let max = -min;
    for(let i = 0; i < usable.length; i++) {
        let x = usable[i];
        if(x < min) { min = x; }
        if(x > max) { max = x; }
    }
    return [min, max];
}

function iqr(grades) {
    let med1 = compute_median(grades);
    let m = grades;
    let usable = m.map((x) => x[1]);
    /* https://stackoverflow.com/questions/18496898/sorting-array-of-float-point-numbers */
    /* wtf? */
    let sorted = usable.sort(function(a,b) { return a - b; });

    let splitrdy = sorted.filter((x) => x != med1);
    
    let split1 = splitrdy.filter((x) => x < med1);
    let split2 = splitrdy.filter((x) => x > med1);

    let medL = compute_median_raw(split1);
    let medR = compute_median_raw(split2);
    let medM = med1;

    let iqrR = medR - medL;
    return iqrR;
}

// computes adjusted factor
function filter_factor_factor(grades, iqr) {
    let lminmax = minmax(grades);
    let med = compute_median(grades);


    /*

        L---I--M--I---H

            |
            v

        L-I----M----I-H
    
    */
    let iqrH = iqr / 2.;

    let boundL = .5 * ((med - iqrH) + lminmax[0]);
    let boundR = .5 * ((med + iqrH) + lminmax[1]);


    // boundL / (med - iqrH)
    // boundR / (med + iqrH)

    let bLa = boundL - med;
    let bRa = boundR - med;


    let fact1 = bLa / iqrH;
    let fact2 = bRa / iqrH;

    fact1 = -fact1;



    return .5 * (fact1 + fact2);
}

function filter_outliers_raw(list, iqr, factor) {
    let med = compute_median_raw(list);
    let new_range = iqr / factor;
    let low = med - new_range;
    let hi = med + new_range;
    return list.filter((x) => x >= low && x <= hi);
}

function filter_outliers(grades, iqr, factor) {
    let med = compute_median(grades);
    let new_range = iqr / factor;
    let low = med - new_range;
    let hi = med + new_range;
    return grades.filter((x) => x[1] >= low && x[1] <= hi);
}

function draw_curve_and_update_vars(avg, wanted_avg, min) {
    let exp = compute_exp(avg, wanted_avg);
    let gain = compute_gain(avg, wanted_avg);


    
    let disp_gain = Math.round(gain * PREC) / PREC;
    let disp_exp = Math.round(exp * PREC) / PREC;
    document.getElementById("output_k").innerHTML = disp_gain;
    document.getElementById("output_k_rc").innerHTML = disp_exp;
    draw_curve(exp, min);
}

function disp_grade(percent) {
    return Math.round(percent * 100);
}

function output_grades_to_table(grades, exp, min) {
    let table = document.getElementById("finalgradetable");

    for(let i = 0; i < row_amount; i++) {
        table.deleteRow(1);
    }

    for(let i = 0; i < grades.length; i++) {
        let grade = grades[i];
        let row = table.insertRow(i + 1);
        let nc  = row.insertCell(0);
        let ogc = row.insertCell(1);
        let ngc = row.insertCell(2);
        nc.textContent = grade[0];
        ogc.textContent = "" + disp_grade(grade[1]);
        ngc.textContent = "" + disp_grade(calc_curve(grade[1], exp, min));
        row_amount = grades.length;
    }
}

function collect_grades() {
    let content = document.getElementById("grades").value;
    let student_grades = content.split("\n");
    let collected = student_grades.map((x) => (x.split(":")));
    let processed = [];
    for(let i = 0; i < collected.length; i++) {
        let elem = collected[i];
        let pair = [elem[0], .01 * +elem[1]];
        if(pair[0] == "\n") { continue; }
        if(isNaN(pair[1])) { continue; }
        processed.push(pair);
    }
    
    return processed;
}

function compute_mean(grades) {
    let sum = 0;
    for(let i = 0; i < grades.length; i++) {
        let grade = grades[i][1];
        sum += grade;
    }
    return sum / grades.length;
}

function compute_mode(grades) {
    let usable = grades.map((x) => x[1]);
    let sorted = usable.sort(function(a, b) { return a - b; });
    let found_mode = sorted[0];
    let found_mode_count = 1;
    let cur_mode = sorted[0];
    let cur_mode_count = 1;

    for(let i = 0; i < sorted.length; i++) {
        let x = sorted[i];
        if(x == cur_mode) {
            cur_mode_count++;
        } else {
            if(cur_mode_count > found_mode_count) {
                found_mode_count = cur_mode_count;
                found_mode = cur_mode;
            }
            
            cur_mode_count = 1;
            cur_mode = x;
        }
    }
    return found_mode;
}

function is_int(v) {
    return Math.floor(v) == v;
}

function compute_median_raw(list) {

    /* https://stackoverflow.com/questions/18496898/sorting-array-of-float-point-numbers */
    /* wtf? */
    
    let sorted = list.sort(function(a,b) { return a - b; });
    let mid = (list.length - 1) / 2;
    if(is_int(mid)) {
        return list[mid];
    } else {
        let a = Math.floor(mid);
        let b = Math.ceil(mid);
        return .5 * (list[a] + list[b]);
    }
    return NaN;   
} 

function compute_median(grades) {
    let m = grades;
    let usable = m.map((x) => x[1]);

    return compute_median_raw(usable);
}

function compute_range(grades) {
    let minmaxes = minmax(grades);
    return minmaxes[1] - minmaxes[0];
}

function compute_mean_median(grades) {
    return .5 * (compute_mean(grades) + compute_median(grades));
}

function calculate() {

    let grades_unfiltered = collect_grades();
    let grades;
    switch(document.getElementById("outlier").value) {
        case "none":
            grades = grades_unfiltered;
            break;
        case "stat":
            let iqrR = iqr(grades_unfiltered);
            let ff = .2 / filter_factor_factor(grades_unfiltered, iqrR);
            grades = filter_outliers(grades_unfiltered, iqrR, document.getElementById("outlier_factor").value * ff);
            break;
        default:
            grades = grades_unfiltered;
            break;
    }

    let avg;

    let filtered_num = grades_unfiltered.length - grades.length;
    let mean = compute_mean(grades);
    let median = compute_median(grades);
    let mode = compute_mode(grades);

    let stddev_sum = 0;
    for(let i = 0; i < grades.length; i++) {
        let x = .01 * grades[i][1];
        console.log(x - mean);
        stddev_sum += Math.pow(x - mean, 2.);
    }

    stddev_sum /= grades.length;

    let stddev = Math.sqrt(stddev_sum);

    let stddev_over_mean = stddev * compute_range(grades);


    document.getElementById("outliers_filt").value = filtered_num;
    document.getElementById("mmm").innerHTML = "" + disp_grade(mean) + ", " + disp_grade(median) + ", " + disp_grade(mode);
    
    document.getElementById("stddev").value = Math.round(stddev * PREC) / PREC;
    document.getElementById("stddev_m").value = "" + disp_grade(stddev_over_mean) + "%";    
    

    switch(document.getElementById("avg_method").value) {
        case "mean": avg = compute_mean(grades); break;
        case "median": avg = compute_median(grades); break;
        case "meanmed": avg = compute_mean_median(grades); break;
        default: avg = 0.5;
    }
    

    let wanted = .01 * document.getElementById("avg_percent").value;
    let min = .01 * document.getElementById("min_percent").value;
    draw_curve_and_update_vars(avg, wanted, min);
    output_grades_to_table(grades_unfiltered, compute_exp(avg, wanted), min);
}

function setup_listeners() {

    canvas = document.getElementById("canv");
    ctx = canvas.getContext("2d");
    
    document.getElementById("calc").onclick = function() {
        calculate();
    }
}


document.addEventListener('DOMContentLoaded', function() {
    setup_listeners();
    console.log("yippe");
});



console.log("helloworld");


