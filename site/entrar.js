(function(){'use strict';
// Botão "Entrar": pergunta se a pessoa é orientador/a ou está à procura de orientador/a.
var b=document.getElementById('entrar'),d=document.getElementById('dentrar');if(!b||!d||!d.showModal)return;
b.addEventListener('click',function(){d.showModal()});
document.getElementById('dentrar-x').addEventListener('click',function(){d.close()});
d.addEventListener('click',function(e){if(e.target===d)d.close()});
})();
