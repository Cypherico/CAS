// Calculator checks indexed to the VCAA 2023 Mathematical Methods Exam 2 paper.
const rows = [];
const year = 2023;
const check = (question, topic, source, expected, notes) => rows.push({ year, question, topic,
  checks: [{ source, expected, ...(typeof expected === 'number' ? { approximate: true } : {}) }], ...(notes ? { notes } : {}) });
const reasoning = (question, topic, notes) => rows.push({ year, question, topic, checks: [], notes });

check('A1','Sine amplitude and angular period','{abs(-1/2),2*pi/3}','{1/2, (2/3)*pi}');
check('A2','Quadratic symmetry axis','solve(d(a*x^2+2*b*x+c,x)=0,x)','a≠0 and x=-2*b/(2*a) or a=0 and b=0');
check('A3','Intersection of function domains','solve((-2<=x and x<3) and (-1<x and x<=5),x)','x>-1 and x<3');
check('A4','Compatible singular linear system','solve(system(-5*x+5*y=0,4*x-4*y=0),{x,y})','x=y','Find both determinant roots, then test consistency of each system.');
check('A5','Derivative of a fractional power at the origin','derivative(x^(4/3),x)|x=0',0);
check('A6','Subtract definite integrals with a shared endpoint','c-d','c-d','Interval additivity is a mathematical reasoning step.');
check('A7','Domain of a logarithmic composition derivative','domain(ln(1-x),x)','x<1');
check('A8','Complement of repeated non-successes','1-(m/(n+m))^8','1-(m/(n+m))^8','Identify the complement from the model.');
check('A9','Matching trigonometric derivatives at a join','d(sin(-x/2),x)|x=2*pi',0.5);
check('A10','Solve a continuous quantile','nSolve((x-1)^2/40=0.35,x,1,6)',1+Math.sqrt(14));
check('A11','Product rule at a point','3*8+(-7)*2',10);
check('A12','Maximum expected value over a parameter range','fMax(2-7*k-3*k^2,k,0,1/5)','k=0','Evaluate the mean at the maximizing input.');
check('A13','Three fixed Newton iterations','define step(u)=u-(u^3+3*u-3)/(3*u^2+3):step(step(step(1)))',0.8177316820385685);
check('A14','Count tangents through a fixed intercept','define f(x)=x*(3*x-1)*(x+3)*(x+1):dim(zeros(d(f(x),x)*(1/3-x)+f(x),x))','3','The repeated contact at the positive intercept counts as one tangent.');
check('A15','Compare two normal density peaks','normPdf(80,80,10)/normPdf(100,100,20)',2,'Use the mean and the peak heights to match the diagram.');
check('A16','Quotient of product functions','factor((x-1)^2,x)','(x-1)^2','The common constant and one factor are cancelled by hand.');
reasoning('A17','Cylinder net and volume','Read dimensions from the provided net to determine the volume expression.');
check('A18','Count periodic local minima','solve(sin(2*x)=-1,x)|-2*pi<=x<=2*pi','x=(-5/4)*pi or x=(-1/4)*pi or x=(3/4)*pi or x=(7/4)*pi','Verifies one positive integer instance. A general count requires a period argument.');
check('A19','Opposite-sign quadratic roots','solve(4*k^2-9/4<0,k)','k>-3/4 and k<3/4');
check('A20','Boundaries of the common composition domain','solve(sin(x)=-1/sqrt(2),x)|-pi<=x<5',
  'x=(-3/4)*pi or x=(-1/4)*pi or x=(5/4)*pi',
  'Use the sine period and the log input condition x>−1/√2. The surviving component (−1/√2,5π/4) contains zero and is the largest interval.');
check('B1a','Cubic intercepts','zeros(x*(x-2)*(x+1),x)','{-1, 0, 2}');
check('B1b','Both stationary coordinates','define f(x)=x*(x-2)*(x+1):zeros(d(f(x),x),x)→z:{{round(z[1],6),round(f(z[1]),6)},{round(z[2],6),round(f(z[2]),6)}}',
  '{{-0.548584, 0.63113}, {1.21525, -2.112612}}', 'The calculator can leave the coordinates exact by omitting round.');
check('B1ci','Line and cubic intersections','solve(x*(x-2)*(x+1)=x-2,x)','x=(-1-sqrt(5))/2 or x=(sqrt(5)-1)/2 or x=2');
reasoning('B1cii','Write definite integrals for bounded regions','The task asks for signed setup and correct ordering of the region bounds.');
check('B1ciii','Evaluate total bounded area','nInt(abs(x*(x-2)*(x+1)-(x-2)),x,(-1-sqrt(5))/2,(-1+sqrt(5))/2)+nInt(abs(x*(x-2)*(x+1)-(x-2)),x,(-1+sqrt(5))/2,2)',5.946045763020176);
check('B1d','Both repeated-root cases after a vertical shift','define f(x)=x*(x-2)*(x+1):zeros(d(f(x),x),x)→b:{1-2*b[1],b[1],1-2*b[2],b[2]}',
  '{1-(1/3)*(2-2*sqrt(7)), (2-2*sqrt(7))/6, 1-(1/3)*(2+2*sqrt(7)), (2+2*sqrt(7))/6}',
  'Each derivative zero gives b for a suitable vertical shift. Compare the quadratic coefficient to obtain a=1−2b.');
check('B2a','Angular rate and centre height','{2*pi/30,15+60}','{(1/15)*pi, 75}');
check('B2b','Average sinusoidal height','nInt(75-60*cos(pi*t/15),t,0,7.5)/7.5',75-120/Math.PI);
check('B2c','Average rate over a quarter rotation','(75-15)/7.5',8);
check('B2di','Stopped height and resumed speed','{75-60*cos(pi),2}','{135, 2}');
check('B2dii','Phase offsets when motion resumes','solve(cos(pi*(40+n)/15)=-1,n)|-40<=n<=20','n=-25 or n=5','A finite interval checks two consecutive members of the 30-minute family.');
check('B2diii','Piecewise height endpoint','piecewise(75-60*cos(pi*t/15),t<15,135,t<20,75-60*cos(pi*(2*t-25)/15))|t=27.5',15,'Plot the model and label endpoints separately.');
check('B3a','Horizontal asymptote of exponential','limit(2^x+5,x,-infinity)',5);
check('B3b','Exponential derivative coefficient','d(2^x,x)|x=0',Math.log(2));
check('B3ci','Symbolic tangent slope','d(2^x+5,x)|x=a','2^a*ln(2)','Use the slope in point–slope form.');
check('B3cii','Tangent through the origin','nSolve(a*ln(2)*2^a=2^a+5,a,2,3)',2.617847064562699);
check('B3d','Exponential-minus-quadratic inflection','nSolve(ln(2)^2*2^x-2=0,x,1,3)',Math.log2(2/Math.log(2)**2));
check('B3e','Bounded interval of negative derivative','nSolve(ln(2)*2^x-2*x=0,x,0,1)',0.4850896367285635,'Find the second zero in (3,4) and test the intervening interval.');
check('B3f','Newton iterates for exponential-minus-quadratic','define step(u)=u-(2^u-u^2)/(ln(2)*2^u-2*u):step(step(step(0)))',-0.7734702256634284,'Evaluate each intermediate iterate if a table is required.');
check('B3g','Reject zero derivative in Newton’s method','d(2^x-x^2,x)','2^x*ln(2)-2*x',
  'The supplied equation sets this denominator to zero in the Newton update. Explain why an iteration is then undefined.');
check('B3h','Tangency in an exponential family','nSolve(ln(n)=1,n,2,3)',Math.E,'The stationary candidate with equal powers follows from n raised to n on both sides.');
check('B4a','Upper normal probability','normCdf(6.8,infinity,6.7,0.1)',0.15865525393145707);
check('B4b','Ninetieth percentile of a normal model','invNorm(0.9,6.7,0.1)',6.82815515655446);
check('B4c','Probability below the container threshold','normCdf(-infinity,6.95,6.7,0.1)',0.9937903346742238);
check('B4d','At least three successes among four trials','1-binomCdf(4,normCdf(-infinity,6.95,6.7,0.1),2)',0.9997705458440069);
check('B4e','Conditional normal probability','normCdf(6.54,6.86,6.7,0.1)/normCdf(-infinity,6.95,6.7,0.1)',0.8959650597656178);
check('B4f','Normal spread for a central 99% probability','0.16/invNorm(0.995)',0.0621159173007143);
check('B4g','Infer confidence level from proportion interval','2*normCdf(-infinity,(0.9493-0.7382)/2/sqrt((27/32)*(5/32)/32))-1',0.899913314098546);
const density = 'sin(sqrt((v-30)/3))/(6*pi)';
check('B4h','Tail of trigonometric serving-speed density','round(nInt('+density+',v,50,3*pi^2+30),4)',.1345);
check('B4i','Mean of trigonometric serving-speed density','integral(v*'+density+',v,30,3*pi^2+30)',3*Math.PI**2+12,
  'The exact result is independently equivalent to 3π²+12. The Methods suite separately asserts that the direct integral retains a fully symbolic result.');
check('B4j','Normalize and scale a transformed density','linSolve(system(2*a/3=1,b=2/3),{a,b})','{3/2, 2/3}',
  'Take the exact ratio of means to obtain b=2/3. Normalization gives a·b=1.');
reasoning('B5a','Sequence of exponential transformations','Read the symbolic graph transformations from the rule.');
check('B5b','Restricted inverse endpoint','(e^(2-2)+e^(2-2))/2',1,'The increasing half-curve starts at x=2 and its minimum is 1; exchange domain and range.');
const g = 'define g(x)=cosh(x-2):';
const lower = 'nSolve(g(x)=x,x,1,2)', upper = 'nSolve(g(x)=x,x,4,5)';
check('B5ci','Both fixed points of an exponential curve',g+'{round('+lower+',2),round('+upper+',2)}','{1.27, 4.09}');
check('B5cii','Area among inverse branches',g+'round(2*nInt(x-g(x),x,'+lower+','+upper+'),2)',5.56,
  'Reflection in the line y=x doubles the area between that line and g.');
check('B5d','Turning-point locus','2^(-1)*2',1,'For k=2, the turning point has ordinate 2/k; the general exponent follows from the formula.');
check('B5e','First contact with an inverse','round(nSolve(k+arcsinh(k/2)=sqrt(k^2+4)/k,k,1,2),2)',1.27,
  'At first contact on the increasing branch, h(x)=x and h′(x)=1. Eliminate the contact abscissa.');
check('B5f','Area at the specified exponential scale',
  'define h(x)=2*cosh(x-5)/5:define j(x)=ln(5*x/2+sqrt(25*x^2-4)/2)+5:' +
  'round(nInt(j(x)-h(x),x,nSolve(h(x)=j(x),x,.4,5),nSolve(h(x)=j(x),x,6,12)),2)',43.91,
  'Find both actual intersections. The left intersection is off the line y=x.');
export default rows;
