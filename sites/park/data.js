/* 인원 수와 출처. 숫자를 고치려면 여기만 바꾸면 된다.
   n     = 센 사람 수 (모형 속 주황 사람의 수와 같다)
   at    = 모형 속 자리 [왼쪽-오른쪽, 앞-뒤, 높이], view = 카메라 [돌린 각, 내려다보는 각, 거리], open = 지붕을 연다 */
const PARK = {}, PARKS = {
  lotte:{
    name:'롯데월드', total:13849,
    label:'하루 평균 입장객',
    text:'2025년 입장객 505만 5,000명을 365일로 나눈 값입니다. 모형에도 그 수만큼 세웠습니다.',
    link:['입장객 기사 보기', 'https://economist.co.kr/article/view/ecn202610280030'],
    home:{at:[2, -2, 0], view:[-24, 32, 204]},
    places:[
      {n:82, name:'아이스링크', text:'유튜브 영상의 한 장면에서 셌습니다. 찍은 날짜는 확인하지 못했습니다.', link:['센 영상 보기', 'https://www.youtube.com/watch?v=0ksiMnThhy0'], at:[-9.5, 28.6, -2.6], view:[-20, 58, 32], open:1},
      {n:43, name:'퍼레이드 길', text:'2026년 1월 9일 유튜브 영상의 한 장면에서, 퍼레이드를 보는 사람을 셌습니다.', link:['센 영상 보기', 'https://www.youtube.com/watch?v=FiXF8ztkF2M'], at:[1.2, 23.6, .3], view:[86, 54, 17], open:1},
    ],
    tour:[{at:[2, -9, 3.4], view:[-28, 17, 46]}, 0, {at:[13, -14, 5], view:[34, 20, 50]}, 1, {at:[-8, 27, 0], view:[24, 38, 66], open:1}],
  },
  ever:{
    name:'에버랜드', total:12951,
    label:'하루 평균 입장객',
    text:'2025년 입장객 472만 7,000명을 365일로 나눈 값입니다. 모형에도 그 수만큼 세웠습니다.',
    link:['입장객 기사 보기', 'https://economist.co.kr/article/view/ecn202610280030'],
    home:{at:[2, 0, 1], view:[-22, 33, 204]},
    places:[
      {n:202, name:'카니발 광장', text:'2024년 11월 13일 유튜브 영상의 한 장면에서, 퍼레이드를 기다리는 사람을 셌습니다.', link:['센 영상 보기', 'https://www.youtube.com/watch?v=EtTRaX3blLY'], at:[-12.4, -4.6, .5], view:[90, 40, 32]},
      {n:42, name:'퍼레이드 길', text:'2025년 5월 18일 유튜브 영상의 한 장면에서, 길 양쪽에 앉고 선 사람을 셌습니다.', link:['센 영상 보기', 'https://www.youtube.com/watch?v=CyGswBNWF_o'], at:[-18.2, -1.6, .3], view:[150, 44, 19]},
      {n:10, name:'정문', text:'2025년 유튜브 영상의 한 장면에서 셌습니다. 찍는 사람과 공연자는 뺐습니다.', link:['센 영상 보기', 'https://www.youtube.com/watch?v=4KW89c9Z9Ao'], at:[-14, -37.8, .6], view:[-14, 34, 19]},
    ],
    tour:[{at:[-34, 32, 6], view:[-16, 20, 62]}, 0, {at:[8, 20, 1], view:[26, 30, 46]}, 1, {at:[36, 41, 9.5], view:[-34, 12, 78]}, 2],
  },
};
