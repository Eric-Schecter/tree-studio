// Width, crown base, rise, droop, girth, leaf shape and linear foliage colors.
const GREEN=[[.038,.17,.048],[.14,.31,.072]]
export const PROFILES={
    "oak": [.47,.245,.43,0,1.18,"oak",GREEN],
    "ginkgo": [.35,.28,.38,0,.94,"fan",[[.61,.39,.024],[.87,.63,.08]]],
    "zelkova": [.53,.26,.63,0,1.1,"oval",GREEN],
    "plane": [.56,.36,.33,0,1.36,"lobed",GREEN],
    "banyan": [.74,.28,.22,.08,1.75,"oval",[[.022,.105,.045],[.07,.22,.065]]],
    "baobab": [.49,.64,.28,0,3.3,"palmate",GREEN],
    "willow": [.50,.39,.29,.42,1.2,"lance",[[.075,.21,.05],[.22,.39,.095]]],
    "birch": [.29,.20,.38,.085,.72,"oval",[[.072,.23,.043],[.25,.44,.08]]],
    "poplar": [.13,.16,.50,0,.90,"oval",GREEN],
    "locust": [.45,.32,.42,.045,1.0,"compound",GREEN],
    "silk": [.69,.46,.24,0,.95,"compound",GREEN],
    "flame": [.72,.37,.22,0,1.25,"compound",GREEN],
    "cherry": [.51,.28,.32,0,1.05,"oval",GREEN],
    "magnolia": [.40,.28,.42,0,1.05,"oval",GREEN],
    "myrtle": [.38,.17,.40,0,.68,"oval",GREEN],
    "maple": [.55,.21,.28,0,.92,"lobed",[[.30,.025,.021],[.57,.065,.025]]],
    "sweetgum": [.31,.17,.35,0,.95,"lobed",[[.49,.095,.021],[.68,.22,.035]]],
    "tallow": [.45,.28,.37,0,.96,"oval",[[.55,.115,.034],[.16,.31,.06]]],
    "pine": [.49,.34,.27,0,1.13,"needle",[[.023,.11,.057],[.062,.195,.083]]],
}
// Keep flower dimensions and surface properties together for preview and export.
function flower(name,color,size,count,width,flutterSize,options={}){
  return {texture:'petal-'+name,color,size,count,width,flutterSize,
    roughness:.64,normalScale:.65,transmission:1,...options}
}
export const FLOWERS={
  cherry:flower('cherry',[1,.89,.94],.095,5,.56,.0048),
  magnolia:flower('magnolia',[1,.99,.96],.18,7,.30,.0056,
    {roughness:.48,normalScale:.52,transmission:.73}),
  myrtle:flower('ruffle',[.91,.18,.51],.075,6,.55,.0043),
  flame:flower('flame',[1,.136,.038],.105,5,.60,.0054),
  silk:flower('silk',[1,.52,.66],.055,8,.47,.0058),
}
