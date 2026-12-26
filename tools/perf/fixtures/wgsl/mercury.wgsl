// Three.js r184 - Node System

// global
diagnostic( off, derivative_uniformity );


// structs

struct OutputStruct {
	@location( 0 ) color: vec4<f32>
};
var<private> output : OutputStruct;

// uniforms

struct objectStruct {
	nodeUniform0 : mat3x3<f32>,
	nodeUniform1 : vec3<f32>,
	nodeUniform3 : mat4x4<f32>,
	nodeUniform4 : f32,
	nodeUniform5 : f32
};
@binding( 0 ) @group( 1 )
var<uniform> object : objectStruct;

struct renderStruct {
	cameraProjectionMatrix : mat4x4<f32>,
	cameraViewMatrix : mat4x4<f32>,
	cameraPosition : vec3<f32>
};
@binding( 0 ) @group( 0 )
var<uniform> render : renderStruct;

// vars
var<private> DiffuseColor : vec4<f32>;
var<private> mercDir : vec3<f32>;
var<private> normalLocal : vec3<f32>;
var<private> mercGeomNormal : vec3<f32>;
var<private> nodeVar0 : f32;
var<private> nodeVar1 : f32;
var<private> nodeVar2 : f32;
var<private> nodeVar3 : f32;
var<private> nodeVar4 : f32;
var<private> nodeVar5 : f32;
var<private> nodeVar6 : f32;
var<private> nodeVar7 : vec3<f32>;
var<private> nodeVar8 : f32;
var<private> nodeVar9 : f32;
var<private> nodeVar10 : f32;
var<private> nodeVar11 : f32;
var<private> nodeVar12 : f32;
var<private> nodeVar13 : vec3<f32>;
var<private> nodeVar14 : f32;
var<private> nodeVar15 : vec3<f32>;
var<private> nodeVar16 : vec3<f32>;
var<private> nodeVar17 : vec3<f32>;
var<private> nodeVar18 : vec3<f32>;
var<private> nodeVar19 : f32;
var<private> nodeVar20 : vec3<f32>;
var<private> nodeVar21 : vec3<f32>;
var<private> nodeVar22 : vec3<f32>;
var<private> nodeVar23 : vec3<f32>;
var<private> nodeVar24 : f32;
var<private> nodeVar25 : f32;
var<private> nodeVar26 : f32;
var<private> nodeVar27 : f32;
var<private> nodeVar28 : f32;
var<private> nodeVar29 : vec3<f32>;
var<private> nodeVar30 : f32;
var<private> nodeVar31 : f32;
var<private> nodeVar32 : f32;
var<private> nodeVar33 : f32;
var<private> nodeVar34 : f32;
var<private> nodeVar35 : f32;
var<private> nodeVar36 : f32;
var<private> nodeVar37 : f32;
var<private> nodeVar38 : f32;
var<private> nodeVar39 : f32;
var<private> nodeVar40 : f32;
var<private> nodeVar41 : f32;
var<private> nodeVar42 : f32;
var<private> nodeVar43 : f32;
var<private> nodeVar44 : f32;
var<private> nodeVar45 : f32;
var<private> nodeVar46 : f32;
var<private> nodeVar47 : f32;
var<private> nodeVar48 : f32;
var<private> nodeVar49 : f32;
var<private> nodeVar50 : f32;
var<private> nodeVar51 : f32;
var<private> nodeVar52 : f32;
var<private> nodeVar53 : f32;
var<private> nodeVar54 : f32;
var<private> nodeVar55 : f32;
var<private> nodeVar56 : f32;
var<private> nodeVar57 : f32;
var<private> nodeVar58 : f32;
var<private> nodeVar59 : f32;
var<private> nodeVar60 : f32;
var<private> nodeVar61 : f32;
var<private> Output : vec4<f32>;
var<private> nodeVar62 : vec4<f32>;

// codes
fn hash33 ( pIn : vec3<f32> ) -> vec3<f32> {

	var nodeVar0 : vec3<f32>;
	var nodeVar1 : vec3<f32>;

	nodeVar0 = fract( ( pIn * vec3<f32>( 0.1031, 0.103, 0.0973 ) ) );
	nodeVar1 = ( nodeVar0 + vec3<f32>( dot( nodeVar0, ( vec3<f32>( nodeVar0.y, nodeVar0.x, nodeVar0.z ) + vec3<f32>( 33.33 ) ) ) ) );

	return fract( ( vec3<f32>( ( nodeVar1.x + nodeVar1.y ), ( nodeVar1.x + nodeVar1.z ), ( nodeVar1.y + nodeVar1.z ) ) * vec3<f32>( nodeVar1.z, nodeVar1.y, nodeVar1.x ) ) );

}

fn gradNoise3D ( p : vec3<f32> ) -> f32 {

	var nodeVar0 : vec3<f32>;
	var nodeVar1 : vec3<f32>;
	var nodeVar2 : vec3<f32>;

	nodeVar0 = floor( p );
	nodeVar1 = fract( p );
	nodeVar2 = ( ( ( nodeVar1 * nodeVar1 ) * nodeVar1 ) * ( ( nodeVar1 * ( ( nodeVar1 * vec3<f32>( 6.0 ) ) - vec3<f32>( 15.0 ) ) ) + vec3<f32>( 10.0 ) ) );

	return clamp( ( ( mix( mix( mix( dot( ( ( hash33( nodeVar0 ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), nodeVar1 ), dot( ( ( hash33( ( nodeVar0 + vec3<f32>( 1.0, 0.0, 0.0 ) ) ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), ( nodeVar1 - vec3<f32>( 1.0, 0.0, 0.0 ) ) ), nodeVar2.x ), mix( dot( ( ( hash33( ( nodeVar0 + vec3<f32>( 0.0, 1.0, 0.0 ) ) ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), ( nodeVar1 - vec3<f32>( 0.0, 1.0, 0.0 ) ) ), dot( ( ( hash33( ( nodeVar0 + vec3<f32>( 1.0, 1.0, 0.0 ) ) ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), ( nodeVar1 - vec3<f32>( 1.0, 1.0, 0.0 ) ) ), nodeVar2.x ), nodeVar2.y ), mix( mix( dot( ( ( hash33( ( nodeVar0 + vec3<f32>( 0.0, 0.0, 1.0 ) ) ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), ( nodeVar1 - vec3<f32>( 0.0, 0.0, 1.0 ) ) ), dot( ( ( hash33( ( nodeVar0 + vec3<f32>( 1.0, 0.0, 1.0 ) ) ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), ( nodeVar1 - vec3<f32>( 1.0, 0.0, 1.0 ) ) ), nodeVar2.x ), mix( dot( ( ( hash33( ( nodeVar0 + vec3<f32>( 0.0, 1.0, 1.0 ) ) ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), ( nodeVar1 - vec3<f32>( 0.0, 1.0, 1.0 ) ) ), dot( ( ( hash33( ( nodeVar0 + vec3<f32>( 1.0, 1.0, 1.0 ) ) ) * vec3<f32>( 2.0 ) ) - vec3<f32>( 1.0 ) ), ( nodeVar1 - vec3<f32>( 1.0, 1.0, 1.0 ) ) ), nodeVar2.x ), nodeVar2.y ), nodeVar2.z ) * 0.62 ) + 0.5 ), 0.0, 1.0 );

}

fn fbm3D_4 ( pIn : vec3<f32> ) -> f32 {

	var nodeVar0 : vec3<f32>;
	var nodeVar1 : vec3<f32>;

	nodeVar0 = ( ( vec3<f32>( ( ( pIn.y * 0.8 ) + ( pIn.z * 0.6 ) ), ( ( ( pIn.x * -0.8 ) + ( pIn.y * 0.36 ) ) - ( pIn.z * 0.48 ) ), ( ( ( pIn.x * -0.6 ) - ( pIn.y * 0.48 ) ) + ( pIn.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );
	nodeVar1 = ( ( vec3<f32>( ( ( nodeVar0.y * 0.8 ) + ( nodeVar0.z * 0.6 ) ), ( ( ( nodeVar0.x * -0.8 ) + ( nodeVar0.y * 0.36 ) ) - ( nodeVar0.z * 0.48 ) ), ( ( ( nodeVar0.x * -0.6 ) - ( nodeVar0.y * 0.48 ) ) + ( nodeVar0.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );

	return ( ( ( ( ( 0.0 + ( gradNoise3D( pIn ) * 0.5 ) ) + ( gradNoise3D( nodeVar0 ) * 0.25 ) ) + ( gradNoise3D( nodeVar1 ) * 0.125 ) ) + ( gradNoise3D( ( ( vec3<f32>( ( ( nodeVar1.y * 0.8 ) + ( nodeVar1.z * 0.6 ) ), ( ( ( nodeVar1.x * -0.8 ) + ( nodeVar1.y * 0.36 ) ) - ( nodeVar1.z * 0.48 ) ), ( ( ( nodeVar1.x * -0.6 ) - ( nodeVar1.y * 0.48 ) ) + ( nodeVar1.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) ) ) * 0.0625 ) ) / 0.9375 );

}

fn fbm3D_3 ( pIn : vec3<f32> ) -> f32 {

	var nodeVar0 : vec3<f32>;

	nodeVar0 = ( ( vec3<f32>( ( ( pIn.y * 0.8 ) + ( pIn.z * 0.6 ) ), ( ( ( pIn.x * -0.8 ) + ( pIn.y * 0.36 ) ) - ( pIn.z * 0.48 ) ), ( ( ( pIn.x * -0.6 ) - ( pIn.y * 0.48 ) ) + ( pIn.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) );

	return ( ( ( ( 0.0 + ( gradNoise3D( pIn ) * 0.5 ) ) + ( gradNoise3D( nodeVar0 ) * 0.25 ) ) + ( gradNoise3D( ( ( vec3<f32>( ( ( nodeVar0.y * 0.8 ) + ( nodeVar0.z * 0.6 ) ), ( ( ( nodeVar0.x * -0.8 ) + ( nodeVar0.y * 0.36 ) ) - ( nodeVar0.z * 0.48 ) ), ( ( ( nodeVar0.x * -0.6 ) - ( nodeVar0.y * 0.48 ) ) + ( nodeVar0.z * 0.64 ) ) ) * vec3<f32>( 2.03 ) ) + vec3<f32>( 17.3, -11.7, 5.9 ) ) ) * 0.125 ) ) / 0.875 );

}

fn craterField3D ( p : vec3<f32> ) -> f32 {

	var nodeVar0 : vec3<f32>;
	var nodeVar1 : vec3<f32>;
	var nodeVar2 : vec3<f32>;
	var nodeVar3 : f32;
	var nodeVar4 : f32;
	var nodeVar5 : f32;
	var nodeVar6 : f32;
	var nodeVar7 : vec3<f32>;
	var nodeVar8 : vec3<f32>;
	var nodeVar9 : f32;
	var nodeVar10 : f32;
	var nodeVar11 : f32;
	var nodeVar12 : f32;
	var nodeVar13 : vec3<f32>;
	var nodeVar14 : vec3<f32>;
	var nodeVar15 : f32;
	var nodeVar16 : f32;
	var nodeVar17 : f32;
	var nodeVar18 : f32;
	var nodeVar19 : vec3<f32>;
	var nodeVar20 : vec3<f32>;
	var nodeVar21 : f32;
	var nodeVar22 : f32;
	var nodeVar23 : f32;
	var nodeVar24 : f32;
	var nodeVar25 : vec3<f32>;
	var nodeVar26 : vec3<f32>;
	var nodeVar27 : f32;
	var nodeVar28 : f32;
	var nodeVar29 : f32;
	var nodeVar30 : f32;
	var nodeVar31 : vec3<f32>;
	var nodeVar32 : vec3<f32>;
	var nodeVar33 : f32;
	var nodeVar34 : f32;
	var nodeVar35 : f32;
	var nodeVar36 : f32;
	var nodeVar37 : vec3<f32>;
	var nodeVar38 : vec3<f32>;
	var nodeVar39 : f32;
	var nodeVar40 : f32;
	var nodeVar41 : f32;
	var nodeVar42 : f32;
	var nodeVar43 : vec3<f32>;
	var nodeVar44 : vec3<f32>;
	var nodeVar45 : f32;
	var nodeVar46 : f32;
	var nodeVar47 : f32;
	var nodeVar48 : f32;

	nodeVar0 = floor( ( p - vec3<f32>( 0.5 ) ) );
	nodeVar1 = ( nodeVar0 + vec3<f32>( 0.0, 0.0, 0.0 ) );
	nodeVar2 = hash33( ( nodeVar1 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar3 = mix( 0.1, 0.44, ( nodeVar2.y * nodeVar2.y ) );
	nodeVar4 = clamp( ( length( ( p - ( nodeVar1 + ( ( hash33( nodeVar1 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar3 ), 0.0, 1.5 );
	nodeVar5 = clamp( nodeVar4, 0.0, 1.0 );
	nodeVar6 = clamp( ( 1.0 - ( abs( ( nodeVar4 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );
	nodeVar7 = ( nodeVar0 + vec3<f32>( 1.0, 0.0, 0.0 ) );
	nodeVar8 = hash33( ( nodeVar7 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar9 = mix( 0.1, 0.44, ( nodeVar8.y * nodeVar8.y ) );
	nodeVar10 = clamp( ( length( ( p - ( nodeVar7 + ( ( hash33( nodeVar7 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar9 ), 0.0, 1.5 );
	nodeVar11 = clamp( nodeVar10, 0.0, 1.0 );
	nodeVar12 = clamp( ( 1.0 - ( abs( ( nodeVar10 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );
	nodeVar13 = ( nodeVar0 + vec3<f32>( 0.0, 1.0, 0.0 ) );
	nodeVar14 = hash33( ( nodeVar13 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar15 = mix( 0.1, 0.44, ( nodeVar14.y * nodeVar14.y ) );
	nodeVar16 = clamp( ( length( ( p - ( nodeVar13 + ( ( hash33( nodeVar13 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar15 ), 0.0, 1.5 );
	nodeVar17 = clamp( nodeVar16, 0.0, 1.0 );
	nodeVar18 = clamp( ( 1.0 - ( abs( ( nodeVar16 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );
	nodeVar19 = ( nodeVar0 + vec3<f32>( 1.0, 1.0, 0.0 ) );
	nodeVar20 = hash33( ( nodeVar19 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar21 = mix( 0.1, 0.44, ( nodeVar20.y * nodeVar20.y ) );
	nodeVar22 = clamp( ( length( ( p - ( nodeVar19 + ( ( hash33( nodeVar19 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar21 ), 0.0, 1.5 );
	nodeVar23 = clamp( nodeVar22, 0.0, 1.0 );
	nodeVar24 = clamp( ( 1.0 - ( abs( ( nodeVar22 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );
	nodeVar25 = ( nodeVar0 + vec3<f32>( 0.0, 0.0, 1.0 ) );
	nodeVar26 = hash33( ( nodeVar25 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar27 = mix( 0.1, 0.44, ( nodeVar26.y * nodeVar26.y ) );
	nodeVar28 = clamp( ( length( ( p - ( nodeVar25 + ( ( hash33( nodeVar25 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar27 ), 0.0, 1.5 );
	nodeVar29 = clamp( nodeVar28, 0.0, 1.0 );
	nodeVar30 = clamp( ( 1.0 - ( abs( ( nodeVar28 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );
	nodeVar31 = ( nodeVar0 + vec3<f32>( 1.0, 0.0, 1.0 ) );
	nodeVar32 = hash33( ( nodeVar31 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar33 = mix( 0.1, 0.44, ( nodeVar32.y * nodeVar32.y ) );
	nodeVar34 = clamp( ( length( ( p - ( nodeVar31 + ( ( hash33( nodeVar31 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar33 ), 0.0, 1.5 );
	nodeVar35 = clamp( nodeVar34, 0.0, 1.0 );
	nodeVar36 = clamp( ( 1.0 - ( abs( ( nodeVar34 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );
	nodeVar37 = ( nodeVar0 + vec3<f32>( 0.0, 1.0, 1.0 ) );
	nodeVar38 = hash33( ( nodeVar37 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar39 = mix( 0.1, 0.44, ( nodeVar38.y * nodeVar38.y ) );
	nodeVar40 = clamp( ( length( ( p - ( nodeVar37 + ( ( hash33( nodeVar37 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar39 ), 0.0, 1.5 );
	nodeVar41 = clamp( nodeVar40, 0.0, 1.0 );
	nodeVar42 = clamp( ( 1.0 - ( abs( ( nodeVar40 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );
	nodeVar43 = ( nodeVar0 + vec3<f32>( 1.0, 1.0, 1.0 ) );
	nodeVar44 = hash33( ( nodeVar43 + vec3<f32>( 17.1, 31.7, 11.3 ) ) );
	nodeVar45 = mix( 0.1, 0.44, ( nodeVar44.y * nodeVar44.y ) );
	nodeVar46 = clamp( ( length( ( p - ( nodeVar43 + ( ( hash33( nodeVar43 ) * vec3<f32>( 0.64 ) ) + vec3<f32>( 0.18 ) ) ) ) ) / nodeVar45 ), 0.0, 1.5 );
	nodeVar47 = clamp( nodeVar46, 0.0, 1.0 );
	nodeVar48 = clamp( ( 1.0 - ( abs( ( nodeVar46 - 1.0 ) ) / 0.42 ) ), 0.0, 1.0 );

	return clamp( ( ( ( ( ( ( ( ( 0.0 + ( ( ( ( ( ( nodeVar5 * nodeVar5 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar2.z ) ) + ( ( ( nodeVar6 * nodeVar6 ) * ( 3.0 - ( nodeVar6 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar2.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar2.x ) ) * ( nodeVar3 / 0.28 ) ) ) + ( ( ( ( ( ( nodeVar11 * nodeVar11 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar8.z ) ) + ( ( ( nodeVar12 * nodeVar12 ) * ( 3.0 - ( nodeVar12 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar8.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar8.x ) ) * ( nodeVar9 / 0.28 ) ) ) + ( ( ( ( ( ( nodeVar17 * nodeVar17 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar14.z ) ) + ( ( ( nodeVar18 * nodeVar18 ) * ( 3.0 - ( nodeVar18 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar14.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar14.x ) ) * ( nodeVar15 / 0.28 ) ) ) + ( ( ( ( ( ( nodeVar23 * nodeVar23 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar20.z ) ) + ( ( ( nodeVar24 * nodeVar24 ) * ( 3.0 - ( nodeVar24 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar20.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar20.x ) ) * ( nodeVar21 / 0.28 ) ) ) + ( ( ( ( ( ( nodeVar29 * nodeVar29 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar26.z ) ) + ( ( ( nodeVar30 * nodeVar30 ) * ( 3.0 - ( nodeVar30 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar26.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar26.x ) ) * ( nodeVar27 / 0.28 ) ) ) + ( ( ( ( ( ( nodeVar35 * nodeVar35 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar32.z ) ) + ( ( ( nodeVar36 * nodeVar36 ) * ( 3.0 - ( nodeVar36 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar32.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar32.x ) ) * ( nodeVar33 / 0.28 ) ) ) + ( ( ( ( ( ( nodeVar41 * nodeVar41 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar38.z ) ) + ( ( ( nodeVar42 * nodeVar42 ) * ( 3.0 - ( nodeVar42 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar38.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar38.x ) ) * ( nodeVar39 / 0.28 ) ) ) + ( ( ( ( ( ( nodeVar47 * nodeVar47 ) - 1.0 ) * mix( 0.38, 0.1, nodeVar44.z ) ) + ( ( ( nodeVar48 * nodeVar48 ) * ( 3.0 - ( nodeVar48 * 2.0 ) ) ) * mix( 0.12, 0.015, nodeVar44.z ) ) ) * smoothstep( 0.32, 0.42, nodeVar44.x ) ) * ( nodeVar45 / 0.28 ) ) ), -0.75, 0.45 );

}

fn ridgedFbm3D_3 ( pIn : vec3<f32> ) -> f32 {

	var nodeVar0 : f32;
	var nodeVar1 : f32;
	var nodeVar2 : vec3<f32>;
	var nodeVar3 : f32;
	var nodeVar4 : f32;
	var nodeVar5 : f32;
	var nodeVar6 : f32;

	nodeVar0 = ( ( gradNoise3D( pIn ) * 2.0 ) - 1.0 );
	nodeVar1 = clamp( ( ( 1.025 - sqrt( ( ( nodeVar0 * nodeVar0 ) + 0.06 ) ) ) / 0.78 ), 0.0, 1.0 );
	nodeVar2 = ( ( vec3<f32>( ( ( pIn.y * 0.8 ) + ( pIn.z * 0.6 ) ), ( ( ( pIn.x * -0.8 ) + ( pIn.y * 0.36 ) ) - ( pIn.z * 0.48 ) ), ( ( ( pIn.x * -0.6 ) - ( pIn.y * 0.48 ) ) + ( pIn.z * 0.64 ) ) ) * vec3<f32>( 2.07 ) ) + vec3<f32>( 13.1, -7.4, 21.8 ) );
	nodeVar3 = ( ( gradNoise3D( nodeVar2 ) * 2.0 ) - 1.0 );
	nodeVar4 = clamp( ( ( 1.025 - sqrt( ( ( nodeVar3 * nodeVar3 ) + 0.06 ) ) ) / 0.78 ), 0.0, 1.0 );
	nodeVar5 = ( ( gradNoise3D( ( ( vec3<f32>( ( ( nodeVar2.y * 0.8 ) + ( nodeVar2.z * 0.6 ) ), ( ( ( nodeVar2.x * -0.8 ) + ( nodeVar2.y * 0.36 ) ) - ( nodeVar2.z * 0.48 ) ), ( ( ( nodeVar2.x * -0.6 ) - ( nodeVar2.y * 0.48 ) ) + ( nodeVar2.z * 0.64 ) ) ) * vec3<f32>( 2.07 ) ) + vec3<f32>( 13.1, -7.4, 21.8 ) ) ) * 2.0 ) - 1.0 );
	nodeVar6 = clamp( ( ( 1.025 - sqrt( ( ( nodeVar5 * nodeVar5 ) + 0.06 ) ) ) / 0.78 ), 0.0, 1.0 );

	return ( ( ( ( 0.0 + ( ( nodeVar1 * nodeVar1 ) * 0.5 ) ) + ( ( nodeVar4 * nodeVar4 ) * 0.25 ) ) + ( ( nodeVar6 * nodeVar6 ) * 0.125 ) ) / 0.875 );

}



@fragment
fn main( @location( 0 ) positionLocal : vec3<f32>,
	@location( 1 ) v_positionWorld : vec3<f32>,
	@location( 2 ) nodeVarying5 : vec3<f32> ) -> OutputStruct {

	// flow
	// code

	mercDir = normalize( positionLocal );
	normalLocal = nodeVarying5;
	mercGeomNormal = normalize( normalLocal );
	nodeVar0 = fbm3D_4( ( ( mercDir * vec3<f32>( 3.6 ) ) + vec3<f32>( -2.4, 1.8, 3.1 ) ) );
	nodeVar1 = fbm3D_4( ( ( mercDir * vec3<f32>( 10.0 ) ) + vec3<f32>( 2.9, -3.7, 1.4 ) ) );
	nodeVar2 = ( ( nodeVar0 - 0.5 ) + ( ( nodeVar1 - 0.5 ) * 0.45 ) );
	nodeVar3 = max( max( max( max( max( max( 0.0, smoothstep( 0.9364592642630104, 0.9803831941499368, ( dot( mercDir, vec3<f32>( -0.8095133851313175, 0.2633392841966108, 0.5247289783231451 ) ) + ( nodeVar2 * 0.05 ) ) ) ), smoothstep( 0.8351449847182578, 0.9484777252650315, ( dot( mercDir, vec3<f32>( 0.325107470375664, 0.2079149013619649, 0.9225380894562464 ) ) + ( nodeVar2 * 0.05 ) ) ) ), smoothstep( 0.9859211602132415, 0.9956786159849162, ( dot( mercDir, vec3<f32>( 0.031209633201062226, 0.8391344696876943, -0.543027900367382 ) ) + ( nodeVar2 * 0.05 ) ) ) ), smoothstep( 0.9894190323087124, 0.996753578064813, ( dot( mercDir, vec3<f32>( -0.5253755484224646, -0.7727764857455353, -0.35608571467916983 ) ) + ( nodeVar2 * 0.05 ) ) ) ), smoothstep( 0.9959886047544971, 0.9987701721621216, ( dot( mercDir, vec3<f32>( -0.9258515468577223, -0.2543267312973425, -0.27949387637079287 ) ) + ( nodeVar2 * 0.05 ) ) ) ), smoothstep( 0.9964740739761475, 0.9989190697911708, ( dot( mercDir, vec3<f32>( 0.4775895759290457, 0.7459252309290711, 0.46422381113782396 ) ) + ( nodeVar2 * 0.05 ) ) ) );
	nodeVar4 = smoothstep( 0.55, 0.77, fbm3D_3( ( ( mercDir * vec3<f32>( 5.2 ) ) + vec3<f32>( 6.1, -4.2, 2.3 ) ) ) );
	nodeVar5 = clamp( dot( mercDir, vec3<f32>( 0.809736642794631, 0.18010747037633695, -0.5584692188745207 ) ), -1.0, 1.0 );
	nodeVar6 = fbm3D_3( ( mercDir * vec3<f32>( 24.0 ) ) );
	nodeVar7 = vec3<f32>( ( nodeVar0 - 0.5 ), ( nodeVar1 - 0.5 ), ( nodeVar6 - 0.5 ) );
	nodeVar8 = smoothstep( 0.32, 0.72, fbm3D_3( ( mercDir * vec3<f32>( 15.0 ) ) ) );
	nodeVar9 = clamp( dot( mercDir, vec3<f32>( 0.8375999059336677, -0.5096692726807928, -0.19663069461542007 ) ), -1.0, 1.0 );
	nodeVar10 = clamp( dot( mercDir, vec3<f32>( 0.5099682088412092, 0.15251283386225317, 0.8465649777061378 ) ), -1.0, 1.0 );
	nodeVar11 = clamp( dot( mercDir, vec3<f32>( -0.48389710966179056, -0.6342866505134944, 0.6029295416890247 ) ), -1.0, 1.0 );
	nodeVar12 = clamp( max( max( max( max( 0.0, max( ( ( ( smoothstep( 0.47, 0.75, fbm3D_3( ( ( normalize( ( normalize( ( ( mercDir - ( vec3<f32>( 0.809736642794631, 0.18010747037633695, -0.5584692188745207 ) * vec3<f32>( nodeVar5 ) ) ) + vec3<f32>( 0.00001, 0.00001, 0.00001 ) ) ) + ( nodeVar7 * vec3<f32>( 0.32 ) ) ) ) * vec3<f32>( 5.5 ) ) + ( vec3<f32>( 0.809736642794631, 0.18010747037633695, -0.5584692188745207 ) * vec3<f32>( 9.0 ) ) ) ) ) * nodeVar8 ) * smoothstep( 0.9825663919365915, 0.9998977567423282, ( nodeVar5 + ( ( nodeVar1 - 0.5 ) * 0.05 ) ) ) ) * 0.5 ), ( smoothstep( 0.9989329698129161, 0.9998527708128808, ( nodeVar5 + ( ( nodeVar1 - 0.5 ) * 0.02 ) ) ) * 0.55 ) ) ), max( ( ( ( smoothstep( 0.47, 0.75, fbm3D_3( ( ( normalize( ( normalize( ( ( mercDir - ( vec3<f32>( 0.8375999059336677, -0.5096692726807928, -0.19663069461542007 ) * vec3<f32>( nodeVar9 ) ) ) + vec3<f32>( 0.00001, 0.00001, 0.00001 ) ) ) + ( nodeVar7 * vec3<f32>( 0.32 ) ) ) ) * vec3<f32>( 5.5 ) ) + ( vec3<f32>( 0.8375999059336677, -0.5096692726807928, -0.19663069461542007 ) * vec3<f32>( 9.0 ) ) ) ) ) * nodeVar8 ) * smoothstep( 0.9883183147445792, 0.9999315557807827, ( nodeVar9 + ( ( nodeVar1 - 0.5 ) * 0.05 ) ) ) ) * 0.5 ), ( smoothstep( 0.9992856650619379, 0.9999014408190279, ( nodeVar9 + ( ( nodeVar1 - 0.5 ) * 0.02 ) ) ) * 0.55 ) ) ), max( ( ( ( smoothstep( 0.47, 0.75, fbm3D_3( ( ( normalize( ( normalize( ( ( mercDir - ( vec3<f32>( 0.5099682088412092, 0.15251283386225317, 0.8465649777061378 ) * vec3<f32>( nodeVar10 ) ) ) + vec3<f32>( 0.00001, 0.00001, 0.00001 ) ) ) + ( nodeVar7 * vec3<f32>( 0.32 ) ) ) ) * vec3<f32>( 5.5 ) ) + ( vec3<f32>( 0.5099682088412092, 0.15251283386225317, 0.8465649777061378 ) * vec3<f32>( 9.0 ) ) ) ) ) * nodeVar8 ) * smoothstep( 0.9756787317952123, 0.9998571983988457, ( nodeVar10 + ( ( nodeVar1 - 0.5 ) * 0.05 ) ) ) ) * 0.5 ), ( smoothstep( 0.9985097902679935, 0.9997943678478168, ( nodeVar10 + ( ( nodeVar1 - 0.5 ) * 0.02 ) ) ) * 0.55 ) ) ), max( ( ( ( smoothstep( 0.47, 0.75, fbm3D_3( ( ( normalize( ( normalize( ( ( mercDir - ( vec3<f32>( -0.48389710966179056, -0.6342866505134944, 0.6029295416890247 ) * vec3<f32>( nodeVar11 ) ) ) + vec3<f32>( 0.00001, 0.00001, 0.00001 ) ) ) + ( nodeVar7 * vec3<f32>( 0.32 ) ) ) ) * vec3<f32>( 5.5 ) ) + ( vec3<f32>( -0.48389710966179056, -0.6342866505134944, 0.6029295416890247 ) * vec3<f32>( 9.0 ) ) ) ) ) * nodeVar8 ) * smoothstep( 0.990766245465348, 0.9999459204874394, ( nodeVar11 + ( ( nodeVar1 - 0.5 ) * 0.05 ) ) ) ) * 0.5 ), ( smoothstep( 0.99943557310428, 0.9999221258107526, ( nodeVar11 + ( ( nodeVar1 - 0.5 ) * 0.02 ) ) ) * 0.55 ) ) ), 0.0, 1.0 );
	nodeVar13 = ( mercDir + ( nodeVar7 * vec3<f32>( 0.016 ) ) );
	nodeVar14 = ( ( ( ( craterField3D( ( ( nodeVar13 + vec3<f32>( 2.1, -1.4, 3.3 ) ) * vec3<f32>( 5.0 ) ) ) * 0.42 ) + ( craterField3D( ( ( vec3<f32>( ( ( nodeVar13.x * 0.8 ) - ( nodeVar13.y * 0.6 ) ), ( ( nodeVar13.x * 0.6 ) + ( nodeVar13.y * 0.8 ) ), nodeVar13.z ) + vec3<f32>( -1.3, 2.7, -2.1 ) ) * vec3<f32>( 11.2 ) ) ) * 0.36 ) ) + ( craterField3D( ( ( vec3<f32>( nodeVar13.x, ( ( nodeVar13.y * 0.76 ) - ( nodeVar13.z * 0.65 ) ), ( ( nodeVar13.y * 0.65 ) + ( nodeVar13.z * 0.76 ) ) ) + vec3<f32>( -3.3, 5.1, -1.9 ) ) * vec3<f32>( 24.5 ) ) ) * 0.22 ) ) * mix( 1.0, 0.35, nodeVar3 ) );
	nodeVar15 = normalize( cross( mix( vec3<f32>( 0.0, 0.0, 1.0 ), vec3<f32>( 0.0, 1.0, 0.0 ), step( 0.9, abs( mercGeomNormal.z ) ) ), mercGeomNormal ) );
	nodeVar16 = normalize( ( mercDir + ( nodeVar15 * vec3<f32>( 0.0032 ) ) ) );
	nodeVar17 = ( nodeVar16 + ( nodeVar7 * vec3<f32>( 0.014 ) ) );
	nodeVar18 = ( mercDir + ( nodeVar7 * vec3<f32>( 0.014 ) ) );
	nodeVar19 = ( ( ( ( craterField3D( ( ( nodeVar18 + vec3<f32>( 2.1, -1.4, 3.3 ) ) * vec3<f32>( 5.4 ) ) ) * 0.28 ) + ( craterField3D( ( ( vec3<f32>( ( ( nodeVar18.x * 0.8 ) - ( nodeVar18.y * 0.6 ) ), ( ( nodeVar18.x * 0.6 ) + ( nodeVar18.y * 0.8 ) ), nodeVar18.z ) + vec3<f32>( -1.3, 2.7, -2.1 ) ) * vec3<f32>( 11.5 ) ) ) * 0.28 ) ) + ( ridgedFbm3D_3( ( mercDir * vec3<f32>( 12.0 ) ) ) * 0.22 ) ) + ( fbm3D_3( ( mercDir * vec3<f32>( 24.0 ) ) ) * 0.22 ) );
	nodeVar20 = normalize( cross( mercGeomNormal, nodeVar15 ) );
	nodeVar21 = normalize( ( mercDir + ( nodeVar20 * vec3<f32>( 0.0032 ) ) ) );
	nodeVar22 = ( nodeVar21 + ( nodeVar7 * vec3<f32>( 0.014 ) ) );
	nodeVar23 = normalize( ( object.nodeUniform0 * normalize( ( ( mercGeomNormal - ( nodeVar15 * vec3<f32>( clamp( ( ( ( ( ( ( ( craterField3D( ( ( nodeVar17 + vec3<f32>( 2.1, -1.4, 3.3 ) ) * vec3<f32>( 5.4 ) ) ) * 0.28 ) + ( craterField3D( ( ( vec3<f32>( ( ( nodeVar17.x * 0.8 ) - ( nodeVar17.y * 0.6 ) ), ( ( nodeVar17.x * 0.6 ) + ( nodeVar17.y * 0.8 ) ), nodeVar17.z ) + vec3<f32>( -1.3, 2.7, -2.1 ) ) * vec3<f32>( 11.5 ) ) ) * 0.28 ) ) + ( ridgedFbm3D_3( ( nodeVar16 * vec3<f32>( 12.0 ) ) ) * 0.22 ) ) + ( fbm3D_3( ( nodeVar16 * vec3<f32>( 24.0 ) ) ) * 0.22 ) ) - nodeVar19 ) / 0.0032 ) * 0.0068 ), -0.85, 0.85 ) ) ) ) - ( nodeVar20 * vec3<f32>( clamp( ( ( ( ( ( ( ( craterField3D( ( ( nodeVar22 + vec3<f32>( 2.1, -1.4, 3.3 ) ) * vec3<f32>( 5.4 ) ) ) * 0.28 ) + ( craterField3D( ( ( vec3<f32>( ( ( nodeVar22.x * 0.8 ) - ( nodeVar22.y * 0.6 ) ), ( ( nodeVar22.x * 0.6 ) + ( nodeVar22.y * 0.8 ) ), nodeVar22.z ) + vec3<f32>( -1.3, 2.7, -2.1 ) ) * vec3<f32>( 11.5 ) ) ) * 0.28 ) ) + ( ridgedFbm3D_3( ( nodeVar21 * vec3<f32>( 12.0 ) ) ) * 0.22 ) ) + ( fbm3D_3( ( nodeVar21 * vec3<f32>( 24.0 ) ) ) * 0.22 ) ) - nodeVar19 ) / 0.0032 ) * 0.0068 ), -0.85, 0.85 ) ) ) ) ) ) );
	nodeVar24 = dot( nodeVar23, object.nodeUniform1 );
	nodeVar25 = clamp( nodeVar24, 0.000001, 1.0 );
	nodeVar26 = sqrt( max( ( 1.0 - ( nodeVar25 * nodeVar25 ) ), 0.0 ) );
	nodeVar27 = max( ( nodeVar26 / nodeVar25 ), 0.000001 );
	nodeVar28 = exp( ( -2.7548181219286625 / ( nodeVar27 * nodeVar27 ) ) );
	nodeVar29 = normalize( ( render.cameraPosition - v_positionWorld ) );
	nodeVar30 = clamp( dot( object.nodeUniform1, nodeVar29 ), -1.0, 1.0 );
	nodeVar31 = dot( nodeVar23, nodeVar29 );
	nodeVar32 = clamp( nodeVar31, 0.000001, 1.0 );
	nodeVar33 = sqrt( max( ( 1.0 - ( nodeVar32 * nodeVar32 ) ), 0.0 ) );
	nodeVar34 = ( nodeVar26 * nodeVar33 );
	nodeVar35 = mix( 1.0, clamp( ( ( nodeVar30 - ( nodeVar25 * nodeVar32 ) ) / max( nodeVar34, 0.000001 ) ), -1.0, 1.0 ), step( 0.000001, nodeVar34 ) );
	nodeVar36 = acos( nodeVar35 );
	nodeVar37 = sin( ( nodeVar36 / 2.0 ) );
	nodeVar38 = ( nodeVar37 * nodeVar37 );
	nodeVar39 = max( ( nodeVar33 / nodeVar32 ), 0.000001 );
	nodeVar40 = exp( ( -2.7548181219286625 / ( nodeVar39 * nodeVar39 ) ) );
	nodeVar41 = exp( ( -1.8728436590897348 / nodeVar27 ) );
	nodeVar42 = ( nodeVar36 / 3.141592653589793 );
	nodeVar43 = exp( ( -1.8728436590897348 / nodeVar39 ) );
	nodeVar44 = ( ( 2.0 - nodeVar41 ) - ( nodeVar42 * nodeVar43 ) );
	nodeVar45 = ( ( 2.0 - nodeVar43 ) - ( nodeVar42 * nodeVar41 ) );
	nodeVar46 = step( nodeVar32, nodeVar25 );
	nodeVar47 = mix( ( ( nodeVar25 + ( ( nodeVar26 * 0.33992147143611556 ) * ( ( nodeVar28 - ( nodeVar38 * nodeVar40 ) ) / nodeVar44 ) ) ) * 0.8565486067294322 ), ( ( nodeVar25 + ( ( nodeVar26 * 0.33992147143611556 ) * ( ( ( nodeVar35 * nodeVar40 ) + ( nodeVar38 * nodeVar28 ) ) / nodeVar45 ) ) ) * 0.8565486067294322 ), nodeVar46 );
	nodeVar48 = ( ( nodeVar32 + ( ( nodeVar33 * 0.33992147143611556 ) * ( ( ( nodeVar35 * nodeVar28 ) + ( nodeVar38 * nodeVar40 ) ) / nodeVar44 ) ) ) * 0.8565486067294322 );
	nodeVar49 = ( ( nodeVar32 + ( ( nodeVar33 * 0.33992147143611556 ) * ( ( nodeVar40 - ( nodeVar38 * nodeVar28 ) ) / nodeVar45 ) ) ) * 0.8565486067294322 );
	nodeVar50 = mix( nodeVar48, nodeVar49, nodeVar46 );
	nodeVar51 = ( 0.24162 * 0.24162 );
	nodeVar52 = ( 1.0 - nodeVar51 );
	nodeVar53 = max( nodeVar47, 0.000001 );
	nodeVar54 = sqrt( ( 1.0 - 0.26982 ) );
	nodeVar55 = ( ( 1.0 - nodeVar54 ) / ( 1.0 + nodeVar54 ) );
	nodeVar56 = max( nodeVar50, 0.000001 );
	nodeVar57 = sqrt( ( 1.0 - 0.26982 ) );
	nodeVar58 = ( ( 1.0 - nodeVar57 ) / ( 1.0 + nodeVar57 ) );
	nodeVar59 = ( ( nodeVar32 + ( ( nodeVar33 * 0.33992147143611556 ) * ( nodeVar40 / ( 2.0 - nodeVar43 ) ) ) ) * 0.8565486067294322 );
	nodeVar60 = ( ( nodeVar25 + ( ( nodeVar26 * 0.33992147143611556 ) * ( nodeVar28 / ( 2.0 - nodeVar41 ) ) ) ) * 0.8565486067294322 );
	nodeVar61 = exp( ( tan( ( min( nodeVar36, 3.141591653589793 ) / 2.0 ) ) * -2.0 ) );
	DiffuseColor = vec4<f32>( ( mix( mix( mix( vec3<f32>( 1.04, 0.99, 0.92 ), vec3<f32>( 1.1, 1.0, 0.88 ), nodeVar3 ), vec3<f32>( 0.86, 0.9, 0.96 ), ( nodeVar4 * 0.75 ) ), vec3<f32>( 1.06, 1.05, 1.03 ), ( nodeVar12 * 0.75 ) ) * vec3<f32>( ( ( ( ( ( ( clamp( ( ( ( ( ( ( ( 0.072 + ( ( nodeVar0 - 0.5 ) * 0.02 ) ) + ( ( nodeVar1 - 0.5 ) * 0.014 ) ) + ( ( nodeVar6 - 0.5 ) * 0.01 ) ) * mix( 1.0, 1.16, nodeVar3 ) ) * mix( 1.0, 0.66, nodeVar4 ) ) * ( ( 1.0 + ( max( nodeVar14, 0.0 ) * 0.5 ) ) + ( nodeVar14 * 0.14 ) ) ) + ( nodeVar12 * 0.048 ) ), 0.032, 0.17 ) / 0.07187790032469131 ) * ( ( ( ( 0.26982 / 4.0 ) * ( nodeVar47 / ( nodeVar47 + nodeVar50 ) ) ) * ( ( ( ( ( ( 1.0 + 0.55795 ) / 2.0 ) * ( nodeVar52 / pow( ( ( 1.0 - ( ( 0.24162 * 2.0 ) * nodeVar30 ) ) + nodeVar51 ), 1.5 ) ) ) + ( ( ( 1.0 - 0.55795 ) / 2.0 ) * ( nodeVar52 / pow( ( ( 1.0 + ( ( 0.24162 * 2.0 ) * nodeVar30 ) ) + nodeVar51 ), 1.5 ) ) ) ) * ( 1.0 + ( 2.16265 / ( 1.0 + ( ( sqrt( max( ( 1.0 - ( nodeVar30 * nodeVar30 ) ), 0.0 ) ) / max( ( 1.0 + nodeVar30 ), 0.000001 ) ) / max( 0.05042, 0.000001 ) ) ) ) ) ) + ( ( ( 1.0 / ( 1.0 - ( ( 0.26982 * nodeVar53 ) * ( nodeVar55 + ( ( ( 1.0 - ( ( nodeVar55 * 2.0 ) * nodeVar53 ) ) / 2.0 ) * log( ( ( 1.0 + nodeVar53 ) / nodeVar53 ) ) ) ) ) ) ) * ( 1.0 / ( 1.0 - ( ( 0.26982 * nodeVar56 ) * ( nodeVar58 + ( ( ( 1.0 - ( ( nodeVar58 * 2.0 ) * nodeVar56 ) ) / 2.0 ) * log( ( ( 1.0 + nodeVar56 ) / nodeVar56 ) ) ) ) ) ) ) ) - 1.0 ) ) ) * mix( ( ( ( nodeVar48 / nodeVar59 ) * ( nodeVar25 / nodeVar60 ) ) * ( 0.8565486067294322 / ( ( 1.0 - nodeVar61 ) + ( ( nodeVar61 * 0.8565486067294322 ) * ( nodeVar32 / nodeVar59 ) ) ) ) ), ( ( ( nodeVar49 / nodeVar59 ) * ( nodeVar25 / nodeVar60 ) ) * ( 0.8565486067294322 / ( ( 1.0 - nodeVar61 ) + ( ( nodeVar61 * 0.8565486067294322 ) * ( nodeVar25 / nodeVar60 ) ) ) ) ), nodeVar46 ) ) ) * step( 0.000001, nodeVar24 ) ) * step( 0.000001, nodeVar31 ) ) * smoothstep( -0.04, 0.03, dot( normalize( v_positionWorld ), object.nodeUniform1 ) ) ) * object.nodeUniform4 ) ) ), 1.0 );
	DiffuseColor.w = ( DiffuseColor.w * object.nodeUniform5 );
	DiffuseColor.w = 1.0;
	nodeVar62 = max( vec4<f32>( DiffuseColor.xyz, DiffuseColor.w ), vec4<f32>( 0.0 ) );
	Output = nodeVar62;

	// result

	output.color = nodeVar62;

	return output;

}
